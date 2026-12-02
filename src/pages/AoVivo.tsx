import { useState } from "react";
import { Link } from "react-router-dom";
import { MonitorPlay, Plus, Trash2 } from "lucide-react";
import type { LiveKind } from "../types";
import {
  endMoment, launchMoment, liveKindLabel, momentResults, useAppState, useCoordinator, useOnlineCount,
  can, type MomentDraft,
} from "../data/store";
import { modelosAoVivo } from "../data/licao";
import { BackButton } from "../components/BackButton";
import { LiveResults } from "../components/LiveResults";
import { Switch } from "../components/Switch";
import { attempt } from "../components/Toast";
import { PrayerPanel, SavedEnvelopes } from "../components/envelope/PrayerPanel";

const KINDS: { kind: LiveKind; hint: string }[] = [
  { kind: "enquete", hint: "Votação rápida" },
  { kind: "quiz", hint: "Tem resposta certa" },
  { kind: "pergunta", hint: "Respostas no telão" },
  { kind: "aviso", hint: "Recado pra todos" },
  { kind: "oracao", hint: "Coleta, sorteio e raspadinha" },
];

const draftFor = (kind: LiveKind, pinTop = true, showResults = true): MomentDraft => ({
  kind,
  question: modelosAoVivo[kind].question,
  options: [...modelosAoVivo[kind].options],
  correctIndex: kind === "quiz" ? modelosAoVivo.quiz.correctIndex : undefined,
  pinTop,
  showResults,
});

export default function AoVivo() {
  const coord = useCoordinator();
  if (!coord) {
    return (
      <main className="page">
        <header className="topbar"><BackButton /></header>
        <div className="px stack">
          <h1 className="title-l">Painel ao vivo</h1>
          <p className="muted" style={{ margin: 0 }}>O painel é de quem coordena a classe. A Direção libera o acesso dando a tag certa no dashboard.</p>

        </div>
      </main>
    );
  }
  return <Painel />;
}

function Painel() {
  const s = useAppState();
  const online = useOnlineCount();
  const live = s.live?.status === "live" ? s.live : null;
  const last = s.live;
  const perms = s.user.perms;
  const allowed = KINDS.filter((k) => perms.includes(k.kind === "oracao" ? "envelope" : "aoVivo"));
  const [draft, setDraft] = useState<MomentDraft>(() => draftFor(allowed[0]?.kind ?? "enquete"));
  const hasOpts = draft.kind === "enquete" || draft.kind === "quiz";

  const pick = (kind: LiveKind) => setDraft(draftFor(kind, draft.pinTop, draft.showResults));
  const setOpt = (i: number, v: string) => setDraft({ ...draft, options: draft.options.map((o, k) => (k === i ? v : o)) });
  const removeOpt = (i: number) =>
    setDraft({
      ...draft,
      options: draft.options.filter((_, k) => k !== i),
      correctIndex: draft.correctIndex === undefined ? undefined : draft.correctIndex === i ? 0 : draft.correctIndex > i ? draft.correctIndex - 1 : draft.correctIndex,
    });
  const validOpts = draft.options.filter((o) => o.trim()).length >= 2;
  const canLaunch = draft.question.trim() && (!hasOpts || validOpts);
  const r = last ? momentResults(last) : null;

  return (
    <main style={{ display: "flex", flexDirection: "column", minHeight: "var(--tela)" }}>
      <header style={{ padding: "16px 20px 14px", borderBottom: "1px solid var(--line)" }}>
        <div className="row">
          <BackButton />
          <h1 className="grow" style={{ margin: 0, fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 22 }}>PAINEL AO VIVO</h1>
          <span className={`tag ${live ? "live" : ""}`} style={live ? undefined : { color: "var(--text)", background: "var(--line)" }} role="status">
            {live ? "NO AR" : "PRONTO"}
          </span>
        </div>
        <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>Escola Sabatina · sábado 9h · {online} jovens no app</div>
      </header>

      <div className="px stack" style={{ flex: 1, paddingTop: 16, paddingBottom: 110, gap: 14 }}>
        {live && r ? (
          <section className="card stack" style={{ gap: 10 }} aria-live="polite">
            <div className="kicker">{liveKindLabel(live.kind)} · no ar</div>
            <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.3 }}>{live.question}</div>
            {live.kind === "oracao" ? (
              <PrayerPanel moment={live} online={online} />
            ) : (
              <>
                <LiveResults moment={live} />
                <div className="small muted">
                  {Math.min(r.interacted, online)} de {online} já interagiram · resultado atualiza na hora
                </div>
              </>
            )}
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <Link to="/telao" target="_blank" className="pill outline sm">
                <MonitorPlay size={16} aria-hidden="true" /> Abrir telão
              </Link>
              {can("telao") && <Link to="/controle" className="pill outline sm">Controle remoto</Link>}
            </div>
          </section>
        ) : (
          <>
            <h2 className="eyebrow" style={{ margin: 0 }}>Escolha o momento</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {allowed.map((k) => (
                <button key={k.kind} type="button" className="template" aria-pressed={draft.kind === k.kind} onClick={() => pick(k.kind)}>
                  <span style={{ fontWeight: 800, fontSize: 14 }}>{liveKindLabel(k.kind)}</span>
                  <span style={{ fontSize: 11, opacity: 0.8 }}>{k.hint}</span>
                </button>
              ))}
            </div>

            <section className="card stack" style={{ gap: 10 }}>
              <label htmlFor="pergunta" className="kicker">{liveKindLabel(draft.kind)}{draft.kind === "aviso" ? " · recado" : " · pergunta"}</label>
              <textarea
                id="pergunta"
                rows={2}
                className="edit-input"
                style={{ fontWeight: 700, fontSize: 15, resize: "none" }}
                value={draft.question}
                onChange={(e) => setDraft({ ...draft, question: e.target.value })}
              />
              {hasOpts && (
                <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
                  <legend className="small muted" style={{ marginBottom: 8 }}>
                    Opções{draft.kind === "quiz" ? " (marque a certa)" : ""}
                  </legend>
                  {draft.options.map((o, i) => (
                    <div key={i} className="row" style={{ gap: 8 }}>
                      {draft.kind === "quiz" && (
                        <label style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <span className="sr-only">Opção {i + 1} é a certa</span>
                          <input
                            type="radio"
                            name="certa"
                            checked={draft.correctIndex === i}
                            onChange={() => setDraft({ ...draft, correctIndex: i })}
                            style={{ width: 20, height: 20, accentColor: "var(--lime)" }}
                          />
                        </label>
                      )}
                      <label htmlFor={`opt-${i}`} className="sr-only">Opção {i + 1}</label>
                      <input id={`opt-${i}`} className="edit-input grow" value={o} onChange={(e) => setOpt(i, e.target.value)} />
                      {draft.options.length > 2 && (
                        <button type="button" className="icon-btn dark" aria-label={`Remover opção ${i + 1}`} onClick={() => removeOpt(i)}>
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                  {draft.options.length < 5 && (
                    <button type="button" className="pill outline sm" style={{ alignSelf: "flex-start" }} onClick={() => setDraft({ ...draft, options: [...draft.options, ""] })}>
                      <Plus size={16} aria-hidden="true" /> Opção
                    </button>
                  )}
                </fieldset>
              )}
            </section>

            {last && r && (
              <section className="card outline stack" style={{ gap: 10 }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: "uppercase" }}>Último momento · encerrado</div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{last.question}</div>
                {last.kind === "oracao" ? <PrayerPanel moment={last} online={online} /> : <LiveResults moment={last} />}
                {last.kind !== "oracao" && <div className="small muted">{r.interacted} interagiram</div>}
              </section>
            )}
            <SavedEnvelopes />
          </>
        )}

        <div className="list-box">
          <Switch checked={draft.pinTop} onChange={(v) => setDraft({ ...draft, pinTop: v })}>Fixar no topo do feed</Switch>
          <div style={{ borderTop: "1px solid var(--line)" }}>
            <Switch checked={draft.showResults} onChange={(v) => setDraft({ ...draft, showResults: v })}>
              <span style={{ display: "block" }}>Mostrar resultado pra galera</span>
              <span className="small muted">Depois de votar</span>
            </Switch>
          </div>
        </div>
        {live && <p className="small muted" style={{ margin: 0 }}>Essas opções valem para o próximo momento.</p>}
      </div>

      <div className="cta-bar">
        {live ? (
          <button type="button" className="cta danger" onClick={() => attempt(endMoment)}>Encerrar momento</button>
        ) : (
          <button
            type="button"
            className="cta"
            disabled={!canLaunch}
            style={{ opacity: canLaunch ? 1 : 0.55 }}
            onClick={() => attempt(() => launchMoment(draft), "No ar! O card apareceu no feed de todos.")}
          >
            Lançar pra todos agora
          </button>
        )}
      </div>
    </main>
  );
}
