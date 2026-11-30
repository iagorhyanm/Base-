import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { LiveMoment } from "../../types";
import { hideLetter, liveHistory, prayerPhase, reopenMoment, useAppState } from "../../data/store";
import { attempt } from "../Toast";

const FASES = [
  { key: "coleta", label: "Coleta dos pedidos" },
  { key: "sorteio", label: "Sorteio e entrega" },
  { key: "revelacao", label: "Revelação: raspadinha (próx. sábado)" },
] as const;

/** Painel do coordenador para o Envelope de oração. */
export function PrayerPanel({ moment, online }: { moment: LiveMoment; online: number }) {
  const p = moment.prayer;
  const idx = FASES.findIndex((f) => f.key === moment.phase);
  const live = moment.status === "live";
  const info =
    moment.phase === "coleta" ? `${p?.letters ?? 0} pedidos recebidos de ${online} jovens no app`
    : moment.phase === "sorteio" ? `${p?.drawn ?? 0} pedidos sorteados. Cada um recebeu o de outra pessoa.`
    : `Raspadinhas liberadas. ${p?.scratched ?? 0} de ${p?.drawn ?? 0} já descobriram quem escreveu.`;
  const visible = p?.visible ?? 0;

  return (
    <div className="stack" style={{ gap: 10 }}>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {FASES.map((f, i) => {
          const done = i < idx, cur = i === idx;
          return (
            <li key={f.key} aria-current={cur ? "step" : undefined} className="row" style={{ gap: 10, minHeight: 40, padding: "0 12px", borderRadius: 12, background: cur ? "var(--surface-2)" : "transparent" }}>
              <span style={{ width: 24, height: 24, borderRadius: 12, background: done || cur ? "var(--lime)" : "var(--line)", color: "var(--on-lime)", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{done ? "OK" : i + 1}</span>
              <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: cur ? "var(--text)" : "var(--text-2)" }}>{f.label}</span>
            </li>
          );
        })}
      </ol>
      <div style={{ fontSize: 13, color: "var(--text-3)" }} aria-live="polite">{info}</div>

      {moment.phase === "coleta" && p?.list && p.list.length > 0 && (
        <details>
          <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 700, minHeight: 32 }}>Ver pedidos (sem nome)</summary>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "flex", flexDirection: "column", gap: 6 }}>
            {p.list.map((l) => (
              <li key={l.id} className="row" style={{ gap: 8, padding: "8px 10px", borderRadius: 12, background: "var(--bg)", opacity: l.hidden ? 0.5 : 1 }}>
                <span className="grow" style={{ fontSize: 13, lineHeight: 1.4, textDecoration: l.hidden ? "line-through" : undefined }}>“{l.text}”</span>
                <button type="button" className="pill outline sm" style={{ minHeight: 36 }} onClick={() => attempt(() => hideLetter(l.id, !l.hidden))} aria-label={l.hidden ? "Mostrar pedido de novo" : "Ocultar pedido"}>
                  {l.hidden ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
                  {l.hidden ? "mostrar" : "ocultar"}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {live && moment.phase === "coleta" && (
        <button type="button" className="pill" style={{ minHeight: 48, background: "var(--text)", color: "var(--on-lime)" }} disabled={visible < 2} onClick={() => attempt(() => prayerPhase(moment.id, "sorteio"), "Pedidos sorteados e entregues")}>
          {visible < 2 ? "Precisa de 2 pedidos para sortear" : "Sortear pedidos agora"}
        </button>
      )}
      {live && moment.phase === "sorteio" && (
        <button type="button" className="pill" style={{ minHeight: 48, background: "var(--text)", color: "var(--on-lime)" }} onClick={() => attempt(() => prayerPhase(moment.id, "revelacao"), "Raspadinha liberada pra todos")}>
          Liberar raspadinha pra todos
        </button>
      )}
      {!live && moment.phase === "sorteio" && (
        <button type="button" className="pill lime" style={{ minHeight: 48 }} onClick={() => attempt(() => reopenMoment(moment.id), "Envelope reaberto")}>
          Reabrir para liberar a raspadinha
        </button>
      )}
    </div>
  );
}

/** Envelopes de sábados anteriores, para reabrir e liberar a raspadinha. */
export function SavedEnvelopes() {
  const s = useAppState();
  const [list, setList] = useState<{ id: string; created: number; data: { phase: string; status: string } }[]>([]);
  useEffect(() => {
    liveHistory().then((h) => setList(h.filter((m) => m.data.kind === "oracao" && m.data.status !== "live"))).catch(() => undefined);
  }, [s.live?.id, s.live?.status]);
  if (!list.length) return null;
  return (
    <section className="card outline stack" style={{ gap: 8 }}>
      <h2 className="small muted" style={{ margin: 0, fontWeight: 700, textTransform: "uppercase" }}>Envelopes salvos</h2>
      {list.map((m) => (
        <div key={m.id} className="row" style={{ gap: 10 }}>
          <span className="grow" style={{ fontSize: 13 }}>
            {new Date(m.created).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} · {m.data.phase === "coleta" ? "coleta" : m.data.phase === "sorteio" ? "sorteado" : "revelado"}
          </span>
          {m.data.phase !== "coleta" && (
            <button type="button" className="pill outline sm" onClick={() => attempt(() => reopenMoment(m.id), "Envelope reaberto")}>Reabrir</button>
          )}
        </div>
      ))}
    </section>
  );
}
