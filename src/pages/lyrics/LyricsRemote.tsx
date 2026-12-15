import { useState } from "react";
import { ChevronLeft, ChevronRight, Wifi, WifiOff } from "lucide-react";
// @ts-expect-error módulo JS compartilhado
import { partColor, nextRootPhase, rootActionLabel } from "../../../shared/lyrics.js";
import type { Command, PhoneView } from "./types";
import "./lyrics-remote.css";

type Ack = { ok: boolean; error?: string };
const KIND: Record<PhoneView["kind"], string> = { lyrics: "LETRA", slides: "SLIDES", aviso: "AVISO", root: "BASE ROOT", envelope: "ENVELOPE", enquete: "ENQUETE", checkin: "CHECK-IN" };
const PHASE: Record<string, string> = { lobby: "Lobby", pergunta: "Pergunta", resultado: "Resultado", placar: "Placar", podio: "Pódio" };

/** Entrar com o PIN que aparece no programa do notebook. */
export function PinEntry({ where, connected, error, busy, onPin }: { where: string; connected: boolean; error: string; busy?: boolean; onPin: (pin: string, name: string) => void }) {
  const [pin, setPin] = useState("");
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem("baselyrics:nome") ?? "";
    } catch {
      return "";
    }
  });
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem("baselyrics:nome", name);
    } catch {
      /* sem armazenamento */
    }
    onPin(pin, name);
  };
  return (
    <main className="lr lr-pin">
      <div className="lr-brand">
        BASE <span>LYRICS</span>
      </div>
      <h1>Controle do telão</h1>
      <p className="lr-muted">Digite o PIN que aparece no programa do notebook ({where}).</p>
      {busy ? (
        <p className="lr-muted">Conectando…</p>
      ) : (
        <form onSubmit={go} className="lr-form">
          <input inputMode="numeric" pattern="\d{4}" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="PIN" aria-label="PIN de 4 números" className="lr-pin-in" autoFocus />
          <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Seu nome (opcional)" aria-label="Seu nome" />
          {error && <p className="lr-err">{error}</p>}
          <button type="submit" className="lr-big lime" disabled={pin.length !== 4 || !connected}>
            {connected ? "Entrar" : "Procurando o notebook…"}
          </button>
        </form>
      )}
    </main>
  );
}

/** Controle remoto: a tela atual e a próxima, passar telas, preto/logo/limpar e o quiz. */
export function LyricsRemote({ view, role, connected, via, send }: { view: PhoneView; role: "operador" | "lider"; connected: boolean; via: string; send: (c: Command) => Promise<Ack> }) {
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<"telas" | "ordem" | "musicas" | "quiz" | null>("telas");
  const op = role === "operador";
  const go = async (c: Command) => {
    const r = await send(c);
    setErr(r.ok ? "" : r.error ?? "Não deu certo.");
    if (r.ok && navigator.vibrate) navigator.vibrate(8);
  };
  const root = view.root;
  const last = !!root && root.index >= root.total - 1;
  const nextPhase = root ? nextRootPhase(root.phase, last) : null;

  let nowText = "";
  if (view.screen === "black") nowText = "Tela preta";
  else if (view.screen === "logo") nowText = "Logo da Base";
  else if (view.screen === "clear") nowText = "Tela limpa";
  else if (view.kind === "lyrics") nowText = view.current?.text ?? "Escolha uma música";
  else if (view.kind === "slides") nowText = `${view.deckTitle} · slide ${view.slide + 1} de ${view.slideCount}`;
  else if (view.kind === "aviso") nowText = view.aviso;
  else if (view.kind === "root") nowText = root ? (root.question && (root.phase === "pergunta" || root.phase === "resultado") ? root.question.text : `${root.title} · ${PHASE[root.phase] ?? root.phase}`) : "Base Root";
  else if (view.kind === "envelope") nowText = view.cloud.envelope ? `${view.cloud.envelope.title} · ${view.cloud.envelope.letters} pedidos` : "Envelope de oração";
  else if (view.kind === "enquete") nowText = view.cloud.poll?.question ?? "Enquete";
  else nowText = "QR do check-in";

  return (
    <main className="lr">
      <header className="lr-head">
        <div>
          <h1>CONTROLE REMOTO</h1>
          <p className="lr-muted small">
            <span className={`lr-dot ${connected && view.online !== false ? "on" : "off"}`} />
            {connected ? `Conectado ao telão · ${via}` : "Reconectando…"}
          </p>
        </div>
        <span className={`lr-role ${op ? "op" : ""}`}>{op ? "Operador" : "Líder"}</span>
      </header>
      {!view.online && via === "internet" && (
        <p className="lr-warn"><WifiOff size={14} /> O programa do telão está sem internet. No Wi-Fi da igreja dá para controlar direto.</p>
      )}

      <section className="lr-now">
        <small className="lr-k">NO TELÃO AGORA · {view.kind === "lyrics" && view.songTitle ? view.songTitle.toUpperCase() : KIND[view.kind]}</small>
        {view.kind === "lyrics" && view.current && view.screen === "text" && <span className="lr-tag" style={{ background: partColor(view.current.tag) }}>{view.current.tag}</span>}
        <p className="lr-now-t">{nowText}</p>
        {view.next && view.kind === "lyrics" && (
          <p className="lr-next">
            <b>Próxima:</b> {view.next.text}
          </p>
        )}
      </section>

      {op && (
        <div className="lr-modes">
          {([["black", "Tela preta"], ["logo", "Logo"], ["clear", "Limpar"]] as const).map(([m, label]) => (
            <button key={m} type="button" className={`lr-mode ${view.screen === m ? "on" : ""}`} aria-pressed={view.screen === m} onClick={() => go({ type: "screen.mode", mode: m })}>
              {label}
            </button>
          ))}
        </div>
      )}

      {view.kind === "root" && root && (
        <section className="lr-card lr-root">
          <div className="lr-row">
            <b>{root.title}</b>
            <span className="lr-chip">{PHASE[root.phase] ?? root.phase}</span>
          </div>
          <p className="lr-muted small">
            Código {root.code} · {root.players} jogando · {root.answered}/{root.players} responderam
          </p>
          <button type="button" className="lr-big violet" onClick={() => go(root.phase === "podio" ? { type: "root.end" } : { type: "root.phase", phase: nextPhase as "lobby" })} disabled={root.phase === "podio" && !op}>
            {rootActionLabel(root.phase, last)}
          </button>
        </section>
      )}
      {err && <p className="lr-err">{err}</p>}

      {view.kind === "lyrics" && view.parts.length > 0 && (
        <Fold title={`Telas de ${view.songTitle}`} open={open === "telas"} onToggle={() => setOpen(open === "telas" ? null : "telas")}>
          <div className="lr-tiles">
            {view.parts.map((p, i) => (
              <button key={i} type="button" className={`lr-tile ${i === view.index ? "air" : ""}`} onClick={() => view.songId && go({ type: "lyrics.go", songId: view.songId, index: i })}>
                <span className="lr-tag" style={{ background: partColor(p.tag) }}>{p.tag || i + 1}</span>
                <span className="lr-tile-t">{p.text}</span>
              </button>
            ))}
          </div>
        </Fold>
      )}
      {view.order && op && (
        <Fold title={`Ordem do sábado · ${view.order.title}`} open={open === "ordem"} onToggle={() => setOpen(open === "ordem" ? null : "ordem")}>
          {view.order.items.map((it, i) => (
            <button key={it.id} type="button" className={`lr-li ${it.id === view.orderItemId ? "on" : ""}`} onClick={() => go({ type: "order.goto", itemId: it.id })}>
              <span className="lr-n">{i + 1}</span>
              {it.title}
            </button>
          ))}
        </Fold>
      )}
      <Fold title="Músicas e slides" open={open === "musicas"} onToggle={() => setOpen(open === "musicas" ? null : "musicas")}>
        {view.songs.map((s) => (
          <button key={s.id} type="button" className={`lr-li ${s.id === view.songId && view.kind === "lyrics" ? "on" : ""}`} onClick={() => go({ type: "lyrics.go", songId: s.id, index: 0 })}>
            <span className="lr-n">{s.type === "biblia" ? "Bb" : s.count}</span>
            {s.title}
          </button>
        ))}
        {view.decks.map((d) => (
          <button key={d.id} type="button" className={`lr-li ${d.id === view.deckId && view.kind === "slides" ? "on" : ""}`} onClick={() => go({ type: "slides.go", deckId: d.id, index: 0 })}>
            <span className="lr-n">{d.count}</span>
            {d.title} <small className="lr-muted">slides</small>
          </button>
        ))}
      </Fold>
      {view.quizzes.length > 0 && (
        <Fold title="Base Root" open={open === "quiz"} onToggle={() => setOpen(open === "quiz" ? null : "quiz")}>
          {view.quizzes.map((q) => (
            <button key={q.id} type="button" className="lr-li" onClick={() => go({ type: "root.open", quizId: q.id })}>
              <span className="lr-n violet">Q</span>
              {q.title} <small className="lr-muted">{q.count} perguntas · abrir lobby</small>
            </button>
          ))}
        </Fold>
      )}

      <nav className="lr-bottom">
        <button type="button" className="lr-big" onClick={() => go({ type: "lyrics.prev" })}>
          <ChevronLeft size={22} /> Voltar
        </button>
        <button type="button" className="lr-big lime" onClick={() => go({ type: "lyrics.next" })}>
          Avançar <ChevronRight size={22} />
        </button>
      </nav>
      <p className="lr-foot lr-muted small"><Wifi size={12} /> Base Lyrics</p>
    </main>
  );
}

function Fold({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="lr-card">
      <button type="button" className="lr-fold" aria-expanded={open} onClick={onToggle}>
        <b>{title}</b>
        <ChevronRight size={16} style={{ transform: open ? "rotate(90deg)" : "none" }} />
      </button>
      {open && <div className="lr-fold-body">{children}</div>}
    </section>
  );
}
