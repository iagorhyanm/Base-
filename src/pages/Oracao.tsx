import { useState } from "react";
import { HandHeart } from "lucide-react";
import { addPrayer, prayersThisWeek, toggleAnswered, togglePraying, useAppState } from "../data/store";
import { BackButton } from "../components/BackButton";
import { RevealCard } from "../components/envelope/RevealCard";
import { PersonAvatar } from "../components/Avatar";
import { Modal } from "../components/Modal";
import { attempt } from "../components/Toast";
import { timeAgo } from "../utils";

export default function Oracao() {
  const s = useAppState();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);

  return (
    <main className="page">
      <header className="topbar" style={{ paddingBottom: 20 }}>
        <BackButton fallback="/licao" />
        <h1 className="title-l grow">Mural de oração</h1>
      </header>

      <div className="card sand row" style={{ margin: "0 20px 14px", gap: 12 }}>
        <div className="grow">
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 30, lineHeight: 1 }}>{prayersThisWeek(s)}</div>
          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>orações feitas pela Base essa semana</div>
        </div>
        <button type="button" className="pill dark" onClick={() => setOpen(true)}>Pedir oração</button>
      </div>

      {s.myDraws.length > 0 && (
        <section className="px stack" style={{ gap: 10, marginBottom: 18 }} aria-labelledby="meus-pedidos">
          <h2 id="meus-pedidos" className="h2">Meus pedidos de oração</h2>
          <p className="small muted" style={{ margin: 0 }}>Os pedidos que você recebeu no Envelope de oração. Ore por eles todo dia.</p>
          {s.myDraws.map((d) =>
            d.phase === "revelacao" ? (
              <RevealCard key={d.id} draw={d} animate={false} />
            ) : (
              <article key={d.id} className="paper-lines" style={{ borderRadius: 16, padding: "14px 16px", color: "#412402" }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase", color: "#854F0B" }}>
                  Recebido em {new Date(d.receivedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                </div>
                <p style={{ margin: "6px 0", fontSize: 15, lineHeight: 1.45 }}>“{d.text}”</p>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#3B6D11" }}>Quem escreveu? Você descobre no próximo sábado.</div>
              </article>
            ),
          )}
        </section>
      )}

      <div className="px stack" style={{ gap: 10 }}>
        {s.prayers.length === 0 && (
          <p className="muted" style={{ textAlign: "center", padding: "24px 0" }}>Nenhum pedido ainda. Pelo que a gente pode orar?</p>
        )}
        {s.prayers.map((r) => (
          <article key={r.id} className="card">
            <div className="row">
              <PersonAvatar id={r.authorId || null} name={r.name} color={r.color} size={34} fontSize={12} link={!!r.authorId} />
              <div className="grow">
                <div style={{ fontWeight: 700, fontSize: 14 }}>{r.name}{r.authorId === s.user.id && " (você)"}</div>
                <div className="small muted">{r.pg ? `${r.pg} · ` : ""}{timeAgo(r.createdAt)}</div>
              </div>
              {r.answered && <span className="tag lime">Respondida</span>}
            </div>
            <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.5 }}>{r.text}</p>
            <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className={`pill sm ${r.prayedByMe ? "on" : "outline"}`}
                aria-pressed={r.prayedByMe}
                onClick={() => attempt(() => togglePraying(r.id))}
              >
                <HandHeart size={16} aria-hidden="true" />
                {r.prayedByMe ? "Você orou" : "Estou orando"} · {r.count}
              </button>
              {r.authorId === s.user.id && (
                <button type="button" className="pill sm outline" onClick={() => attempt(() => toggleAnswered(r.id))}>
                  {r.answered ? "Desmarcar respondida" : "Marcar como respondida"}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {open && (
        <Modal title="Pedir oração" onClose={() => setOpen(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              attempt(() => addPrayer(text, anon), "Pedido enviado. A Base vai orar com você.");
              setText("");
              setAnon(false);
              setOpen(false);
            }}
          >
            <div>
              <label htmlFor="pedido" className="label">Pelo que a gente pode orar?</label>
              <textarea id="pedido" rows={4} className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva seu pedido..." />
            </div>
            <label className="row" style={{ minHeight: 44, fontSize: 14, gap: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} style={{ width: 22, height: 22, accentColor: "var(--lime)" }} />
              Pedir como anônimo
            </label>
            <button type="submit" className="cta" disabled={!text.trim()} style={{ opacity: text.trim() ? 1 : 0.55 }}>Enviar pedido</button>
          </form>
        </Modal>
      )}
    </main>
  );
}
