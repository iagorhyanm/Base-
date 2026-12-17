/**
 * /lyrics/ao-vivo — o Base Lyrics no navegador, para quem não pode instalar o programa.
 *
 * A mesma tela do operador do programa, com o motor rodando nesta aba.
 * O telão abre numa segunda janela (/lyrics/telao-tela) e recebe tudo por BroadcastChannel.
 * Os celulares controlam pela internet (/r/<sala>). Só uma aba pode ser o operador por vez.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import css from "../../../../lyrics/renderer/src/lyrics.css?inline";
import { Operador } from "../../../../lyrics/renderer/src/Operador";
import { uploadBig } from "../../../data/api";
import type { Conn } from "../../../../lyrics/renderer/src/conn";
import type { Snapshot } from "../../../../lyrics/renderer/src/types";
import { useAppState } from "../../../data/store";
import { createWebEngine, type WebEngine } from "./engine";
import { CHANNEL, useScopedCss, type TelaoMsg } from "./shared";

type Screen = { label: string; primary: boolean; left: number; top: number; width: number; height: number };

/** Abre e acompanha a janela do telão. Com a permissão de janelas (Chrome), escolhe a tela do projetor. */
function installTelaoWindow() {
  let win: Window | null = null;
  let label = "";
  let screens: Screen[] = [];
  window.baseLyrics = {
    version: "navegador",
    async displays() {
      try {
        const w = window as unknown as { getScreenDetails?: () => Promise<{ screens: (Screen & { availLeft: number; availTop: number; availWidth: number; availHeight: number; isPrimary: boolean })[] }> };
        if (w.getScreenDetails) {
          const d = await w.getScreenDetails();
          screens = d.screens.map((s, i) => ({ label: s.label || `Tela ${i + 1}`, primary: s.isPrimary, left: s.availLeft, top: s.availTop, width: s.availWidth, height: s.availHeight }));
        }
      } catch {
        screens = [];
      }
      if (screens.length > 1) return screens.map((s, i) => ({ id: i, label: s.label, primary: s.primary }));
      screens = [];
      return [{ id: -1, label: "Janela nova", primary: false }];
    },
    async openTelao(id: number) {
      const s = screens[id];
      const feat = s ? `left=${s.left},top=${s.top},width=${s.width},height=${s.height}` : "width=960,height=540";
      win = window.open("/lyrics/telao-tela", "baselyrics-telao", `popup,${feat}`);
      label = s ? s.label : "janela";
      if (!win) throw new Error("O navegador bloqueou a janela. Libere os pop-ups deste site e tente de novo.");
      return { label };
    },
    async closeTelao() {
      win?.close();
      win = null;
    },
    async telaoInfo() {
      return { open: !!win && !win.closed, label };
    },
  };
  return () => {
    win?.close();
    delete window.baseLyrics;
  };
}

export default function LyricsAoVivo() {
  useScopedCss(css);
  const s = useAppState();
  const [conn, setConn] = useState<Conn | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false); // outra aba já é o operador
  const engineRef = useRef<WebEngine | null>(null);

  useEffect(() => {
    let stopped = false;
    let release: () => void = () => undefined;
    const cleanups: (() => void)[] = [];

    const start = async () => {
      const engine = await createWebEngine(s.user.name || "Operador");
      if (stopped) return engine.stop();
      engineRef.current = engine;
      const ch = new BroadcastChannel(CHANNEL);
      let snap: Snapshot | null = null;
      const view = () => engine.phoneView();
      const push = async () => {
        snap = await engine.snapshot();
        setConn((c) => ({ ...(c ?? base), snapshot: snap, view: view() }));
        ch.postMessage({ type: "snap", snap } satisfies TelaoMsg);
      };
      const base: Conn = {
        connected: true,
        snapshot: null,
        view: null,
        role: "local",
        helloError: "",
        send: (cmd) => engine.apply(cmd),
        action: async <T,>(name: string, args: Record<string, unknown> = {}) => {
          const fn = engine.actions[name];
          if (!fn) throw new Error("Ação desconhecida.");
          return (await fn(args)) as T;
        },
        login: () => undefined,
        uploadVideo: async (file, progress) => {
          const url = await uploadBig(file, progress);
          const r = await engine.apply({ type: "screen.video", url }, { role: "local" });
          if (!r.ok) throw new Error(r.error);
        },
      };
      ch.onmessage = (ev: MessageEvent<TelaoMsg>) => {
        const m = ev.data;
        if (m.type === "hello" && snap) ch.postMessage({ type: "snap", snap } satisfies TelaoMsg);
        // Teclado na janela do telão (depois do clique para tela cheia) também passa as telas.
        if (m.type === "key") window.dispatchEvent(new KeyboardEvent("keydown", { key: m.key }));
      };
      cleanups.push(engine.subscribe(() => void push()), installTelaoWindow(), () => ch.close(), () => engine.stop());
      await push();
    };

    // Só uma aba por navegador comanda o telão (a sala e os comandos dos celulares são dela).
    // Tenta algumas vezes: ao recarregar, a aba antiga pode demorar um pouco para soltar.
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    let tries = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const take = () => {
      if (stopped) return;
      locks!.request("base-lyrics-operador", { ifAvailable: true }, (lock) => {
        if (stopped) return;
        if (!lock) {
          if (++tries < 4) retry = setTimeout(take, 400);
          else setBusy(true);
          return;
        }
        return new Promise<void>((resolve) => {
          release = resolve;
          start().catch((e) => setError((e as Error).message));
        });
      });
    };
    if (locks) take();
    else start().catch((e) => setError((e as Error).message));
    cleanups.push(() => clearTimeout(retry));

    return () => {
      stopped = true;
      for (const fn of cleanups.reverse()) fn();
      release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (busy || error)
    return (
      <div className="tv-wait">
        BASE<span>.</span>
        <small>{busy ? "O Base Lyrics já está aberto em outra aba deste navegador." : error}</small>
        <small><Link to="/lyrics" style={{ color: "var(--lime)" }}>Voltar</Link></small>
      </div>
    );
  if (!conn?.snapshot)
    return (
      <div className="tv-wait">
        BASE<span>.</span>
        <small>Ligando o Base Lyrics…</small>
      </div>
    );
  return (
    <>
      <div className="op-narrow">
        <b>Use um computador</b>
        <span>A tela do operador precisa de pelo menos 1200 px de largura. No celular, use o controle: abra o QR que aparece no computador.</span>
      </div>
      <Operador conn={conn} />
    </>
  );
}
