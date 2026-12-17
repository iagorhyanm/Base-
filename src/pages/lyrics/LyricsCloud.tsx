import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Check, Music } from "lucide-react";
import { callServer, onTopics } from "../../data/store";
import { getIdentity, uploadBig } from "../../data/api";
import { LyricsRemote, PinEntry, type RemoteExtras } from "./LyricsRemote";
import type { Command, Order, PhoneView } from "./types";

/**
 * /r/:sala — conectar o celular ao Base Lyrics (LyricsConectar) e controlar pela internet.
 * Com a conta da liderança (Diretor, Coordenador, Professor): operador, sem PIN.
 * Sem conta: nome + PIN do computador (papel líder: passa as telas e solta o quiz).
 * O comando vai para a nuvem e o computador busca em alguns décimos de segundo.
 */
type Session = { screenId: string; token: string; role: "operador" | "lider"; name: string; who?: string; account?: boolean };
type Info = { name: string; code: string; online: boolean; account: { name: string; cargo: string; operador: boolean } | null };
const keyOf = (code: string) => `baselyrics:sala:${code}`;
const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const CARGO: Record<string, string> = { diretor: "DIRETOR", coordenador: "COORDENADOR", professor: "PROFESSOR", jovem: "JOVEM" };

export default function LyricsCloud() {
  const { code = "" } = useParams();
  const [sess, setSess] = useState<Session | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(keyOf(code)) || "null");
    } catch {
      return null;
    }
  });
  const [info, setInfo] = useState<Info | null>(null);
  const [usePin, setUsePin] = useState(false);
  const [view, setView] = useState<PhoneView | null>(null);
  const [online, setOnline] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sess) return;
    callServer<Info>("lyricsRoomInfo", { code })
      .then(setInfo)
      .catch((e) => setErr((e as Error).message));
  }, [sess, code]);

  const join = async (pin?: string, name?: string) => {
    setBusy(true);
    setErr("");
    try {
      const s = await callServer<Session>("lyricsJoin", { code, pin, name });
      localStorage.setItem(keyOf(code), JSON.stringify(s));
      setSess(s);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(async () => {
    if (!sess) return;
    try {
      const r = await callServer<{ mirror: PhoneView | null; online: boolean }>("lyricsView", { screenId: sess.screenId, token: sess.token });
      setView(r.mirror);
      setOnline(r.online);
    } catch (e) {
      if ((e as { status?: number }).status === 401) {
        localStorage.removeItem(keyOf(code));
        setSess(null);
      }
    }
  }, [sess, code]);

  useEffect(() => {
    document.title = "Controle · Base Lyrics";
    if (!sess) return;
    load();
    const off = onTopics((t) => (t.includes("*") || t.includes("screens")) && load());
    const iv = setInterval(load, 4000);
    return () => {
      off();
      clearInterval(iv);
    };
  }, [sess, load]);

  const send = async (cmd: Command) => {
    if (!sess) return { ok: false, error: "Entre de novo." };
    try {
      await callServer("lyricsCmd", { screenId: sess.screenId, token: sess.token, cmd });
      setTimeout(load, 500);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  };

  // Com a conta: vídeo do fundo, músicas e a ordem do sábado vão direto para a conta.
  const extras = useMemo<RemoteExtras>(() => {
    if (!sess?.account || sess.role !== "operador") return { videoBase: API };
    return {
      videoBase: API,
      uploadVideo: (file, progress) => uploadBig(file, progress),
      saveSong: async (title, parts) => {
        await callServer("songSave", { type: "musica", title, author: "", key: "", parts });
      },
      orders: {
        load: () => callServer<Order[]>("lyricsOrders"),
        save: async (o) => {
          await callServer("lyricsOrderSave", { id: o.id, date: o.date, title: o.title, items: o.items });
        },
        subscribe: (fn) => onTopics((t) => (t.includes("*") || t.includes("lyrics_orders")) && fn()),
      },
    };
  }, [sess]);

  if (!sess) {
    const acc = info?.account;
    if (acc?.operador && !usePin)
      return (
        <main className="lr lr-conn">
          <div className="lr-qr">
            <span className="ic"><Music size={26} /></span>
            <div>
              <small>QR LIDO</small>
              <b>Base Lyrics</b>
              <span>{info?.name ?? "Computador da Base"}{info && !info.online ? " · desligado agora" : ""}</span>
            </div>
          </div>
          <section className="lr-who">
            <div className="lr-who-h">
              <span className="lr-av">{initials(acc.name)}</span>
              <div>
                <small>Entrar como</small>
                <b>{acc.name}</b>
                <span className="lr-cargo">{CARGO[acc.cargo] ?? "LIDERANÇA"}</span>
              </div>
            </div>
            <b>Você vai poder:</b>
            <ul className="lr-can">
              {["Passar letras e slides no telão", "Cadastrar músicas na sua conta", "Montar a ordem do sábado", "Soltar o quiz do Base Root"].map((t) => (
                <li key={t}><span><Check size={15} /></span>{t}</li>
              ))}
            </ul>
          </section>
          {err && <p className="lr-err" role="alert">{err}</p>}
          <button type="button" className="lr-big lime" onClick={() => join()} disabled={busy}>
            {busy ? "Conectando…" : "Conectar e controlar"}
          </button>
          <button type="button" className="lr-link" onClick={() => setUsePin(true)}>Não é você? Entrar com PIN</button>
        </main>
      );
    return (
      <PinEntry where={info?.name ?? `sala ${code}`} connected={!busy} error={err} onPin={(pin, name) => join(pin, name)}>
        {!getIdentity() && <a className="lr-link" href="/">Tenho conta da liderança: entrar no app e ler o QR de novo</a>}
        {acc?.operador && usePin && (
          <button type="button" className="lr-link" onClick={() => setUsePin(false)}>Entrar como {acc.name.split(" ")[0]}</button>
        )}
      </PinEntry>
    );
  }
  if (!view) return <PinEntry where={`sala ${code}`} connected busy error="" onPin={() => undefined} />;
  return (
    <LyricsRemote
      view={{ ...view, online }}
      role={sess.role}
      connected={online}
      via="internet"
      send={send}
      extras={extras}
      onBack={() => {
        localStorage.removeItem(keyOf(code));
        setSess(null);
        setView(null);
      }}
    />
  );
}

function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}
