import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
// @ts-expect-error módulo JS compartilhado
import { BACKGROUNDS } from "../../../shared/lyrics.js";
import type { CloudView, LiveState, RootView, Snapshot } from "./types";
import { BgLayer } from "../../../src/pages/lyrics/Fundo";

/** Palco do telão: sempre 1920x1080, escalado para caber (no projetor e na prévia). */
export function Stage({ children, bg }: { children: ReactNode; bg: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setScale(Math.min(el.clientWidth / 1920, el.clientHeight / 1080));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="stage-box" style={{ background: bg }}>
      <div className="stage" style={{ transform: `translate(-50%, -50%) scale(${scale})`, background: bg }}>
        {scale > 0 && children}
      </div>
    </div>
  );
}

const SIZES = [78, 94, 110, 126, 144];

/** Texto que se ajusta sozinho à área (diminui até caber). */
function FitText({ text, level }: { text: string; level: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    let size = SIZES[Math.max(0, Math.min(4, level - 1))];
    el.style.fontSize = `${size}px`;
    for (let i = 0; i < 40 && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); i++) {
      size *= 0.94;
      el.style.fontSize = `${size}px`;
    }
  }, [text, level]);
  return (
    <div ref={ref} className="fit-text">
      {text}
    </div>
  );
}

function Logo({ big }: { big?: boolean }) {
  return (
    <div className={big ? "tv-logo big" : "tv-logo"} aria-label="Base">
      BASE<span>.</span>
    </div>
  );
}

/** Uma camada por conteúdo: a nova entra com fade de 300 ms por cima da antiga. */
function Crossfade({ k, children }: { k: string; children: ReactNode }) {
  const [layers, setLayers] = useState<{ k: string; node: ReactNode; out?: boolean }[]>([{ k, node: children }]);
  useEffect(() => {
    setLayers((ls) => {
      if (ls[ls.length - 1]?.k === k) return ls.map((l, i) => (i === ls.length - 1 ? { ...l, node: children } : l));
      return [...ls.filter((l) => !l.out).map((l) => ({ ...l, out: true })), { k, node: children }];
    });
    const t = setTimeout(() => setLayers((ls) => ls.filter((l) => !l.out)), 320);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, children]);
  return (
    <>
      {layers.map((l) => (
        <div key={l.k} className={l.out ? "layer out" : "layer in"}>
          {l.node}
        </div>
      ))}
    </>
  );
}

export function bgCss(id: string) {
  return (BACKGROUNDS as { id: string; css: string }[]).find((b) => b.id === id)?.css ?? "#07110B";
}
const AC = ["#C6F432", "#FF7A59", "#5BC0EB", "#B69CFF"];

/** Prévia das telas do app (Base Root, envelope, enquete, check-in) no operador e sem internet. */
function CloudCard({ kind, root, cloud }: { kind: LiveState["kind"]; root: RootView | null; cloud: CloudView }) {
  if (kind === "root" && root?.question && (root.phase === "pergunta" || root.phase === "resultado")) {
    return (
      <div className="cc">
        <div className="cc-q">{root.question.text}</div>
        <div className="cc-ans">
          {root.question.options.map((o, i) => (
            <div key={i} style={{ background: AC[i] }}>
              <b>{"ABCD"[i]}</b> {o}
              {root.counts && <span>{root.counts[i]}</span>}
            </div>
          ))}
        </div>
      </div>
    );
  }
  const title =
    kind === "root"
      ? root
        ? { lobby: `Entre com o código ${root.code}`, placar: "Placar", podio: "Pódio" }[root.phase] ?? "Base Root"
        : "Base Root"
      : kind === "envelope"
        ? cloud.envelope?.title ?? "Envelope de oração"
        : kind === "enquete"
          ? cloud.poll?.question ?? "Enquete"
          : "Check-in";
  const kicker = { root: "BASE ROOT", envelope: "ENVELOPE", enquete: "ENQUETE", checkin: "CHECK-IN" }[kind as "root"] ?? "";
  return (
    <div className="cc center">
      <div className="cc-k">{kicker}</div>
      <div className="cc-t">{title}</div>
    </div>
  );
}

/**
 * O telão. `live` = janela do projetor (as telas da nuvem vêm do app da Base num iframe).
 * Na prévia do operador, as telas da nuvem viram um resumo.
 */
export function TelaoView({ snap, live = false }: { snap: Snapshot; live?: boolean }) {
  const { state, lib, status, root, cloud } = snap;
  const bg = bgCss(state.bg);
  const song = state.songId ? lib.songs[state.songId] : null;
  const part = song?.parts[state.index];
  const deck = state.deckId ? lib.decks[state.deckId] : null;
  const isCloud = ["root", "envelope", "enquete", "checkin"].includes(state.kind);
  const iframeSrc = live && status.appUrl && status.loggedIn ? `${status.appUrl.replace(/\/$/, "")}/telao?key=${status.screenKey}&embed=1` : null;

  let key = `${state.screen}`;
  let content: ReactNode = null;
  if (state.screen === "black") content = <div className="tv-black" />;
  else if (state.screen === "logo") content = <Logo big />;
  else if (state.screen === "clear") content = null;
  else if (state.kind === "lyrics" && part) {
    key = `l:${state.songId}:${state.index}`;
    content = <FitText text={part.text} level={state.fontSize} />;
  } else if (state.kind === "slides" && deck?.slides[state.slide]) {
    key = `s:${state.deckId}:${state.slide}`;
    content = <img className="tv-slide" src={deck.slides[state.slide]} alt="" />;
  } else if (state.kind === "aviso" && state.aviso) {
    key = `a:${state.aviso}`;
    content = (
      <div className="tv-aviso">
        <div className="cc-k">AVISO</div>
        <FitText text={state.aviso} level={state.fontSize} />
      </div>
    );
  } else if (isCloud) {
    key = `c:${state.kind}`;
    content = live && iframeSrc && status.online ? null : !live ? <CloudCard kind={state.kind} root={root} cloud={cloud} /> : (
      <div className="cc center">
        <Logo big />
        <div className="cc-t" style={{ fontSize: 40, opacity: 0.7 }}>{status.loggedIn ? "Sem internet: esta tela vem da nuvem" : "Entre na conta da liderança para usar esta tela"}</div>
      </div>
    );
  }
  const showCloudFrame = live && iframeSrc && isCloud && state.screen === "text" && status.online;
  const showTitle = state.screen === "text" && state.kind === "lyrics" && song;

  return (
    <Stage bg={state.screen === "black" ? "#000" : bg}>
      {state.screen !== "black" && !showCloudFrame && <BgLayer bg={state.bg} dim={state.dim ?? 40} videoSrc={status.videoSrc} />}
      {iframeSrc && (
        <iframe
          title="Telão da Base"
          src={iframeSrc}
          className="tv-frame"
          style={{ visibility: showCloudFrame ? "visible" : "hidden" }}
          allow="autoplay; fullscreen"
        />
      )}
      {!showCloudFrame && (
        <>
          <Crossfade k={key}>{content}</Crossfade>
          {state.screen !== "black" && state.screen !== "logo" && state.kind !== "slides" && <div className="tv-mark">BASE.</div>}
          {showTitle && <div className="tv-title">{song.title}</div>}
        </>
      )}
    </Stage>
  );
}
