import type { LiveMoment } from "../types";
import { momentResults } from "../data/store";

/** Resultado em tempo real: barras por opção ou nuvem de palavras. Usado no painel e no telão. */
export function LiveResults({ moment, big }: { moment: LiveMoment; big?: boolean }) {
  const r = momentResults(moment);

  if (moment.kind === "enquete" || moment.kind === "quiz") {
    return (
      <div className="stack" style={{ gap: big ? 16 : 8 }}>
        {moment.options.map((label, i) => (
          <div key={i} className={`opt dark${moment.kind === "quiz" && i === moment.correctIndex ? " right" : ""}`}>
            <span className="bar" style={{ ["--p" as string]: r.pct[i] / 100 }} />
            <span className="lbl">{label}</span>
            <span className="pct">{r.pct[i]}%</span>
          </div>
        ))}
      </div>
    );
  }

  if (moment.kind === "pergunta") {
    if (!r.words.length) return <p className="muted small" style={{ margin: 0 }}>As palavras aparecem aqui assim que chegarem.</p>;
    const max = r.words[0].n;
    return (
      <div className="words" style={{ gap: big ? 14 : 6 }}>
        {r.words.map((w, i) => (
          <span
            key={w.word}
            className={`word${i === 0 ? " top" : ""}`}
            style={big ? undefined : { fontSize: 12 + Math.round((w.n / max) * 8) }}
          >
            {w.word}
            {w.n > 1 && <span style={{ opacity: 0.6, marginLeft: 6, fontSize: "0.75em" }}>{w.n}</span>}
          </span>
        ))}
      </div>
    );
  }

  return null;
}
