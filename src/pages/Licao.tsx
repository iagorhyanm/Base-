import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Flame, HandHeart, Users } from "lucide-react";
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
      <div className="px stack" style={{ paddingTop: 24 }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <div>
            <div className="eyebrow">Escola Sabatina · {licao.quarter}</div>
            <h1 className="title-xl">Lição</h1>
          </div>
          <div className="row" style={{ gap: 6, padding: "6px 12px", borderRadius: 16, background: "var(--surface)" }}>
            <Flame size={16} fill="var(--lime)" color="var(--lime)" aria-hidden="true" />
            <span style={{ fontWeight: 800, fontSize: 14, whiteSpace: "nowrap" }}>
              {s.user.studyStreak} dias<span className="sr-only"> seguidos estudando</span>
            </span>
          </div>
        </div>

        <section className="card paper" style={{ padding: 20, borderRadius: 24 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: "var(--mid)" }}>
            Lição {licao.number} · semana de {licao.dates}
          </div>
          <h2 style={{ margin: "8px 0 0", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26, lineHeight: 1.05, letterSpacing: -0.5 }}>
            {licao.title}
          </h2>
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1.5px solid var(--paper-line)" }}>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--mid)" }}>Verso para memorizar</div>
            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4, lineHeight: 1.45 }}>
              {licao.verse} — {licao.verseRef}
            </div>
          </div>
          <div className="row" style={{ gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button type="button" className="pill dark sm" onClick={() => setTraining(true)}>
              {s.user.verseMemorized ? "Treinar de novo" : "Treinar o verso"}
            </button>
            <button
              type="button"
              className="pill outline-dark sm"
              onClick={() => attempt(() => postStory(`${licao.verse} — ${licao.verseRef}`), "Verso postado no seu story")}
            >
              Postar no story
            </button>
          </div>
        </section>

        <section>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="h2" style={{ fontSize: 18 }}>Estudo da semana</h2>
            <span className="muted" style={{ fontSize: 13 }}>{s.studyDone.length}/6 dias</span>
          </div>
          <ol className="stack" style={{ gap: 8, marginTop: 10, padding: 0, listStyle: "none" }}>
            {licao.days.map((d, i) => {
              const done = s.studyDone.includes(d.key);
              const isToday = d.key === today;
              return (
                <li key={d.key}>
                  <Link
                    to={`/licao/${d.key}`}
                    className="card sm row"
                    style={{ minHeight: 56, padding: "0 14px", gap: 12, background: isToday ? "var(--surface-2)" : undefined }}
                  >
                    <span
                      style={{
                        width: 34, height: 34, borderRadius: 17, flexShrink: 0, display: "flex", alignItems: "center",
                        justifyContent: "center", fontSize: 11, fontWeight: 800,
                        background: done ? "var(--lime)" : isToday ? "var(--text)" : "var(--line)",
                        color: done || isToday ? "var(--on-lime)" : "var(--text-2)",
                      }}
                      aria-hidden="true"
                    >
                      {done ? "OK" : i + 1}
                    </span>
                    <span className="grow">
                      <span className="small muted" style={{ display: "block" }}>{d.name}</span>
                      <span style={{ fontWeight: 700, fontSize: 14 }}>{d.title}</span>
                      <span className="sr-only">{done ? ", feito" : isToday ? ", hoje" : ", pendente"}</span>
                    </span>
                    {isToday && !done && <span className="tag lime" aria-hidden="true">Hoje</span>}
                    {done && <span className="small" style={{ color: "var(--lime)", fontWeight: 700 }} aria-hidden="true">Feito</span>}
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
          <HandHeart size={26} color="var(--sand)" aria-hidden="true" />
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
