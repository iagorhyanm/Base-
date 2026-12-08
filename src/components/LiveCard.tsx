import { useEffect, useState } from "react";
import type { LiveMoment } from "../types";
import { liveKindLabel, momentResults, myResponse, respondMoment } from "../data/store";
import { attempt } from "./Toast";
import { PrayerMoment } from "./envelope/PrayerMoment";

/** Card "AO VIVO NA BASE" no feed do jovem. */
export function LiveCard({ moment }: { moment: LiveMoment }) {
  const mine = myResponse(moment);

  // Vibra curto quando um momento novo aparece (uma vez por momento).
  useEffect(() => {
    const key = `base21:vibrou:${moment.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      navigator.vibrate?.(80);
    } catch {
      /* sem suporte */
    }
  }, [moment.id]);
  const [word, setWord] = useState("");
  const r = momentResults(moment);
  const hasOpts = moment.kind === "enquete" || moment.kind === "quiz";
  const voted = mine?.option !== undefined;
  const reveal = voted && moment.showResults;

  let note = voted ? (moment.showResults ? "Voto registrado. Resultado ao vivo" : "Voto registrado!") : "Toque para votar";
  if (moment.kind === "quiz" && voted && moment.showResults) {
    note = mine!.option === moment.correctIndex ? "Acertou! +10 pontos pro seu perfil" : "Quase! A certa está em verde";
  } else if (moment.kind === "quiz" && voted) {
    note = mine!.option === moment.correctIndex ? "Acertou! +10 pontos pro seu perfil" : "Voto registrado!";
  }

  return (
    <section className="live-card" aria-label="Ao vivo na Base" aria-live="polite">
      <div className="row" style={{ gap: 8 }}>
        <span className="live-dot" aria-hidden="true" />
        <span style={{ fontSize: 12, fontWeight: 900, letterSpacing: 1 }}>AO VIVO NA BASE</span>
        <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "var(--mid)" }}>{liveKindLabel(moment.kind)}</span>
      </div>
      <div className="live-q">{moment.question}</div>
      {moment.kind === "oracao" && <PrayerMoment key={`${moment.id}:${moment.phase}`} moment={moment} />}

      {hasOpts && (
        <>
          <div className="stack" style={{ gap: 8 }}>
            {moment.options.map((label, i) => {
              const right = moment.kind === "quiz" && reveal && i === moment.correctIndex;
              const isMine = mine?.option === i;
              return (
                <button
                  key={i}
                  type="button"
                  className={`opt paper${isMine ? " mine" : ""}${right ? " right" : ""}`}
                  disabled={voted}
                  aria-pressed={isMine}
                  onClick={() => attempt(() => respondMoment({ option: i }))}
                >
                  <span className="bar" style={{ ["--p" as string]: reveal ? r.pct[i] / 100 : 0 }} />
                  <span className="lbl">{label}</span>
                  {reveal && <span className="pct">{r.pct[i]}%</span>}
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--mid)" }}>{note}</div>
        </>
      )}

      {moment.kind === "pergunta" &&
        (mine?.word ? (
          <div style={{ fontSize: 14, fontWeight: 700 }}>Resposta enviada: "{mine.word}". Olha o telão!</div>
        ) : (
          <form
            className="row"
            style={{ gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (word.trim()) attempt(() => respondMoment({ word }));
            }}
          >
            <label htmlFor="palavra" className="sr-only">Sua palavra</label>
            <input
              id="palavra"
              className="field paper grow"
              style={{ height: 48, padding: "0 14px" }}
              placeholder="Sua palavra"
              maxLength={24}
              value={word}
              onChange={(e) => setWord(e.target.value)}
            />
            <button type="submit" className="pill dark" style={{ height: 48, borderRadius: 14 }}>Enviar</button>
          </form>
        ))}

      {moment.kind === "aviso" && (
        <button
          type="button"
          className="pill dark"
          style={{ alignSelf: "flex-start" }}
          disabled={!!mine}
          onClick={() => attempt(() => respondMoment({ ack: true }))}
        >
          {mine ? "Ok, entendido" : "Entendi"}
        </button>
      )}

      {moment.kind === "pergunta" && mine?.word && moment.showResults && r.words.length > 0 && (
        <div className="words">
          {r.words.slice(0, 8).map((w) => (
            <span key={w.word} className={`word${w.word.toLowerCase() === mine.word!.toLowerCase() ? " top" : ""}`} style={{ fontSize: 13 }}>
              {w.word}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
