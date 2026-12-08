import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, Flame, HandHeart, Send, Users } from "lucide-react";
import { postStory, useAppState } from "../data/store";
import { licao } from "../data/licao";
import { VerseTrainer } from "../components/VerseTrainer";
import { attempt } from "../components/Toast";
import { todayLessonKey } from "../utils";

export default function Licao() {
  const s = useAppState();
  const [training, setTraining] = useState(false);
  const today = todayLessonKey();

  return (
    <main className="page with-nav">
      <div className="px stack" style={{ paddingTop: 18, gap: 14 }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <div>
            <div className="eyebrow">Escola Sabatina · {licao.quarter}</div>
            <h1 className="title-xl">Lição</h1>
          </div>
          <div className="row" style={{ gap: 6, padding: "8px 12px", borderRadius: 16, background: "var(--surface)", border: "1px solid var(--border)", flexShrink: 0 }}>
            <Flame size={16} fill="var(--coral)" color="var(--coral)" aria-hidden="true" />
            <span style={{ fontWeight: 800, fontSize: 14, whiteSpace: "nowrap" }}>
              {s.user.studyStreak} dias<span className="sr-only"> seguidos estudando</span>
            </span>
          </div>
        </div>

        <section className="blk cream" style={{ padding: 18, borderRadius: 32 }}>
          <svg className="blk-shape" aria-hidden="true" width="150" height="150" viewBox="0 0 100 100" style={{ right: -50, top: -50, opacity: 0.1 }}>
            <rect x="8" y="8" width="84" height="84" rx="26" fill="none" stroke="#07110B" strokeWidth="12" />
          </svg>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: "var(--green-ink)", position: "relative" }}>
            Lição {licao.number} · semana de {licao.dates}
          </div>
          <h2 style={{ margin: "8px 0 0", fontWeight: 900, fontSize: 28, lineHeight: 1, letterSpacing: -1, position: "relative" }}>
            {licao.title}
          </h2>
          <div style={{ marginTop: 14, padding: 14, borderRadius: 20, background: "rgba(255,210,63,.35)" }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: "var(--green-ink)" }}>Verso para memorizar</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4, lineHeight: 1.45 }}>
              {licao.verse} — {licao.verseRef}
            </div>
          </div>
          <div className="row" style={{ gap: 8, marginTop: 14 }}>
            <button type="button" className="pill dark grow" style={{ minHeight: 52 }} onClick={() => setTraining(true)}>
              {s.user.verseMemorized ? "Treinar de novo" : "Treinar o verso"}
            </button>
            <button
              type="button"
              className="pill outline-dark"
              aria-label="Postar o verso no seu story"
              style={{ width: 52, minHeight: 52, padding: 0 }}
              onClick={() => attempt(() => postStory(`${licao.verse} — ${licao.verseRef}`), "Verso postado no seu story")}
            >
              <Send size={20} aria-hidden="true" />
            </button>
          </div>
        </section>

        <section>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="h2">Estudo da semana</h2>
            <span style={{ fontSize: 14, fontWeight: 800, color: "var(--lime)" }}>{s.studyDone.length} de 6</span>
          </div>
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 6, marginTop: 10 }}>
            {licao.days.map((d) => (
              <span key={d.key} style={{ height: 6, borderRadius: 3, background: s.studyDone.includes(d.key) ? "var(--lime)" : d.key === today ? "var(--mid)" : "var(--surface-2)" }} />
            ))}
          </div>
          <ol className="stack" style={{ gap: 8, marginTop: 10, padding: 0, listStyle: "none" }}>
            {licao.days.map((d, i) => {
              const done = s.studyDone.includes(d.key);
              const isToday = d.key === today;
              return (
                <li key={d.key}>
                  <Link
                    to={`/licao/${d.key}`}
                    className={`card sm row${isToday && !done ? " lime" : ""}`}
                    style={{ minHeight: 60, padding: "0 12px", gap: 12, borderRadius: 22, color: isToday && !done ? "var(--on-lime)" : undefined }}
                  >
                    <span
                      style={{
                        width: 36, height: 36, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center",
                        justifyContent: "center", fontSize: 14, fontWeight: 900,
                        background: done ? "var(--lime)" : isToday ? "var(--on-lime)" : "var(--surface-2)",
                        color: done ? "var(--on-lime)" : isToday ? "var(--lime)" : "var(--muted)",
                      }}
                      aria-hidden="true"
                    >
                      {done ? <Check size={20} strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="grow">
                      <span style={{ display: "block", fontSize: 12, fontWeight: 600, opacity: 0.8 }}>{d.name}</span>
                      <span style={{ fontWeight: 800, fontSize: 15 }}>{d.title}</span>
                      <span className="sr-only">{done ? ", feito" : isToday ? ", hoje" : ", pendente"}</span>
                    </span>
                    {isToday && !done && <span className="tag" style={{ background: "var(--on-lime)", color: "var(--lime)" }} aria-hidden="true">Hoje</span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>

        <Link to="/sabado" className="card outline row" style={{ gap: 12 }}>
          <Users size={26} color="var(--lime)" aria-hidden="true" />
          <span className="grow">
            <span style={{ display: "block", fontWeight: 800, fontSize: 15 }}>Sábado: discussão na classe</span>
            <span className="small muted">Sábado, 9h · com {licao.teacher}</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>

        <Link to="/oracao" className="card outline row" style={{ gap: 12 }}>
          <HandHeart size={26} color="var(--coral)" aria-hidden="true" />
          <span className="grow">
            <span style={{ display: "block", fontWeight: 800, fontSize: 15 }}>Mural de oração</span>
            <span className="small muted">Peça oração ou ore pela galera da Base</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>

      {training && <VerseTrainer verse={licao.verse} reference={licao.verseRef} onClose={() => setTraining(false)} />}
    </main>
  );
}
