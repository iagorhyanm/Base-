/**
 * /lyrics/telao-tela — a janela do telão do Base Lyrics no navegador.
 * Recebe o que mostrar da aba do operador (mesmo navegador, BroadcastChannel).
 * Um clique deixa em tela cheia; depois disso, as setas também passam as telas.
 */
import { useEffect, useState } from "react";
import css from "../../../../lyrics/renderer/src/lyrics.css?inline";
import { TelaoView } from "../../../../lyrics/renderer/src/TelaoView";
import type { Snapshot } from "../../../../lyrics/renderer/src/types";
import { CHANNEL, useScopedCss, type TelaoMsg } from "./shared";

export default function LyricsTelaoTela() {
  useScopedCss(css, "telao-body");
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    document.title = "Telão · Base Lyrics";
    const ch = new BroadcastChannel(CHANNEL);
    ch.onmessage = (ev: MessageEvent<TelaoMsg>) => {
      if (ev.data.type === "snap") setSnap(ev.data.snap);
    };
    ch.postMessage({ type: "hello" } satisfies TelaoMsg);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F11") return;
      ch.postMessage({ type: "key", key: e.key } satisfies TelaoMsg);
    };
    const onFs = () => setFull(!!document.fullscreenElement);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      ch.close();
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  const goFull = () => {
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div className="tv-root" onClick={full ? undefined : goFull}>
      {snap ? <TelaoView snap={snap} live /> : <div className="tv-wait">BASE<span>.</span><small>Abra o Base Lyrics na outra aba.</small></div>}
      {!full && (
        <button type="button" className="tv-full" onClick={goFull}>
          Clique para tela cheia
        </button>
      )}
    </div>
  );
}
