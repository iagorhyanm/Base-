import { useEffect, useRef, useState } from "react";
import { Pin, Send } from "lucide-react";
import { sendPGMessage, votePGPoll, useAppState } from "../data/store";
import { BackButton } from "../components/BackButton";
import { attempt } from "../components/Toast";
import { clock } from "../utils";

export default function ChatPG() {
  const s = useAppState();
  const pg = s.pg;
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [pg.messages.length]);

  return (
    <main style={{ display: "flex", flexDirection: "column", height: "100dvh" }}>
      <header className="topbar bordered">
        <BackButton />
        <span
          aria-hidden="true"
          style={{
            width: 44, height: 44, borderRadius: 14, background: "var(--green)", color: "var(--on-lime)", display: "flex",
            alignItems: "center", justifyContent: "center", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 16, flexShrink: 0,
          }}
        >
          PG
        </span>
        <div className="grow">
          <h1 style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>{pg.name}</h1>
          <div className="small muted">{pg.members} {pg.members === 1 ? "membro" : "membros"} no app · líder: {pg.leader}</div>
        </div>
      </header>

      <div className="card sm row" style={{ margin: "12px 20px 0", padding: "12px 14px" }}>
        <Pin size={20} color="var(--lime)" aria-hidden="true" />
        <div className="grow" style={{ fontSize: 13 }}>
          <span className="sr-only">Próximo encontro: </span><b>{pg.next}</b> {pg.nextPlace}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }} aria-label="Mensagens" role="log">
        {pg.messages.map((m, i) => {
          const me = m.authorId === s.user.id;
          const showName = !me && pg.messages[i - 1]?.authorId !== m.authorId;
          return (
            <div key={m.id} style={{ display: "flex", flexDirection: "column", alignSelf: me ? "flex-end" : "flex-start", maxWidth: "78%" }}>
              {showName && <span style={{ fontSize: 11, fontWeight: 700, color: m.color, margin: "0 0 3px 4px" }}>{m.name}</span>}
              <div
                style={{
                  padding: "10px 14px", borderRadius: 18, fontSize: 14, lineHeight: 1.4,
                  background: me ? "var(--lime)" : "var(--surface)", color: me ? "var(--on-lime)" : "var(--text)",
                }}
              >
                {me && <span className="sr-only">Você: </span>}
                {m.text}
              </div>
              <span className="muted" style={{ fontSize: 10, margin: "2px 6px 0", alignSelf: me ? "flex-end" : "flex-start" }}>{clock(m.createdAt)}</span>
            </div>
          );
        })}

        {pg.messages.length === 0 && (
          <p className="muted small" style={{ textAlign: "center" }}>Ninguém falou nada ainda. Manda um oi pro PG!</p>
        )}
        {pg.poll && (
        <div className="card sm" style={{ alignSelf: "flex-start", width: "78%", borderRadius: 18 }}>
          <div className="kicker">Enquete</div>
          <div style={{ fontWeight: 700, fontSize: 14, margin: "4px 0 10px" }}>{pg.poll?.question}</div>
          <div className="stack" style={{ gap: 6 }}>
            {pg.poll!.options.map((o, i) => (
              <button
                key={o.label}
                type="button"
                className={`opt surface${pg.poll!.myVote === i ? " mine" : ""}`}
                aria-pressed={pg.poll!.myVote === i}
                onClick={() => attempt(() => votePGPoll(i))}
                style={{ background: pg.poll!.myVote === i ? "var(--line)" : "transparent" }}
              >
                <span className="lbl" style={{ fontSize: 13 }}>{o.label}</span>
                <span className="muted" style={{ fontSize: 13 }}>{o.votes}</span>
              </button>
            ))}
          </div>
        </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="row"
        style={{ gap: 8, padding: "10px 16px calc(16px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--line)" }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          attempt(() => sendPGMessage(text));
          setText("");
        }}
      >
        <label htmlFor="msg" className="sr-only">Mensagem</label>
        <input
          id="msg"
          className="field grow"
          style={{ height: 44, padding: "0 16px", borderRadius: 22, fontSize: 14 }}
          placeholder="Mensagem pro PG"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
        />
        <button type="submit" className="icon-btn" aria-label="Enviar" style={{ background: "var(--lime)", color: "var(--on-lime)" }}>
          <Send size={20} aria-hidden="true" />
        </button>
      </form>
    </main>
  );
}
