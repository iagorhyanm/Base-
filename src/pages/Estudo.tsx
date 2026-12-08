import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import type { LessonDayKey } from "../types";
import { saveAnswer, setStudyDone, useAppState } from "../data/store";
import { licao } from "../data/licao";
import { BackButton } from "../components/BackButton";
import { PersonAvatar } from "../components/Avatar";
import { Switch } from "../components/Switch";
import { attempt, toast } from "../components/Toast";
import { todayLessonKey } from "../utils";

const TAMANHOS = [15, 17, 19];

export default function Estudo() {
  const { dia } = useParams();
  const key = (dia === "hoje" ? todayLessonKey() : dia) as LessonDayKey | null;
  const day = licao.days.find((d) => d.key === key);
  const s = useAppState();
  const mine = s.answers.find((a) => a.day === key && a.authorId === s.user.id);
  const [text, setText] = useState(mine?.text ?? "");
  const [shared, setShared] = useState(mine?.shared ?? true);
  const [size, setSize] = useState(0);

  useEffect(() => {
    setText(mine?.text ?? "");
    setShared(mine?.shared ?? true);
    // Recarrega a resposta só quando troca de dia.
  }, [key]);

  if (!day) return <Navigate to="/licao" replace />;

  const done = s.studyDone.includes(day.key);
  const others = s.answers.filter((a) => a.day === day.key && a.shared);

  return (
    <main className="page with-cta">
      <header className="topbar">
        <BackButton label="Voltar para a lição" fallback="/licao" />
        <div className="grow">
          <div className="small muted" style={{ fontWeight: 600 }}>Lição {licao.number} · {day.name}</div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>Estudo do dia</div>
        </div>
        <div className="row" role="group" aria-label="Tamanho do texto" style={{ gap: 0, borderRadius: 18, border: "1px solid var(--border)", background: "var(--surface)", overflow: "hidden", flexShrink: 0 }}>
          <button type="button" className="pr" aria-label="Diminuir o texto" disabled={size === 0} onClick={() => setSize(size - 1)} style={{ width: 44, height: 46, border: 0, background: "transparent", fontWeight: 800, fontSize: 14, opacity: size === 0 ? 0.4 : 1 }}>
            A−
          </button>
          <span aria-hidden="true" style={{ width: 1, height: 24, background: "var(--border)" }} />
          <button type="button" className="pr" aria-label="Aumentar o texto" disabled={size === TAMANHOS.length - 1} onClick={() => setSize(size + 1)} style={{ width: 44, height: 46, border: 0, background: "transparent", fontWeight: 800, fontSize: 17, opacity: size === TAMANHOS.length - 1 ? 0.4 : 1 }}>
            A+
          </button>
        </div>
      </header>

      <div className="px stack" style={{ paddingTop: 4 }}>
        <h1 className="title-l" style={{ fontSize: 32, letterSpacing: -1, lineHeight: 1 }}>{day.title}</h1>

        <div className="blk sun row" style={{ flexDirection: "row", gap: 12, padding: "12px 12px 12px 16px", borderRadius: 24 }}>
          <BookOpen size={22} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div className="grow">
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Leia na Bíblia</div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>{day.reading}</div>
          </div>
          <a
            className="pill dark sm"
            href={`https://www.bible.com/search/bible?q=${encodeURIComponent(day.reading)}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`Abrir ${day.reading} na Bíblia`}
            style={{ minHeight: 36 }}
          >
            Abrir
          </a>
        </div>

        <p style={{ margin: 0, fontSize: TAMANHOS[size], lineHeight: 1.6, color: "var(--text-body)" }}>{day.text}</p>

        <section className="card paper on-paper" style={{ borderRadius: 32 }}>
          <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: "var(--green-ink)" }}>Pergunta do dia</div>
          <div style={{ fontWeight: 800, fontSize: 17, lineHeight: 1.3, marginTop: 6 }}>{day.question}</div>
          <label htmlFor="resp" style={{ display: "block", fontSize: 12, fontWeight: 700, marginTop: 12 }}>Sua resposta</label>
          <textarea
            id="resp"
            rows={3}
            className="field paper"
            style={{ marginTop: 6 }}
            placeholder="Escreva o que você entendeu..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
            <Switch inline trackFirst checked={shared} onChange={setShared}>Mostrar pra classe</Switch>
            <button
              type="button"
              className="pill dark sm"
              onClick={() => attempt(() => saveAnswer(day.key, text, shared), text.trim() ? "Resposta salva" : "Resposta apagada")}
            >
              Salvar
            </button>
          </div>
        </section>

        <section>
          <h2 className="h2" style={{ marginBottom: 10 }}>O que a classe respondeu</h2>
          <div className="stack" style={{ gap: 8 }}>
            {others.length === 0 && <p className="muted small" style={{ margin: 0 }}>Ninguém compartilhou ainda.</p>}
            {others.map((a) => (
              <div key={a.id} className="card sm" style={{ padding: "12px 14px" }}>
                <div className="row" style={{ gap: 8 }}>
                  <PersonAvatar id={a.authorId || null} name={a.name} color={a.color} size={32} fontSize={11} link={!!a.authorId} />
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{a.authorId === s.user.id ? `${a.name} (você)` : a.name}</span>
                </div>
                <p style={{ margin: "8px 0 0", fontSize: 15, lineHeight: 1.45, color: "var(--text-body)" }}>{a.text}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="cta-bar">
        <button
          type="button"
          className={`cta${done ? " done" : ""}`}
          aria-pressed={done}
          onClick={() =>
            attempt(async () => {
              await setStudyDone(day.key, !done);
              if (!done) toast(`Estudo feito! ${s.user.studyStreak + 1} dias seguidos`);
            })
          }
        >
          {done ? "Estudo concluído" : "Marcar estudo como feito"}
        </button>
      </div>
    </main>
  );
}
