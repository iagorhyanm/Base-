import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { EventKind } from "../types";
import { toggleEventGoing, classGoingCount, useAppState } from "../data/store";
import { attempt } from "../components/Toast";
import { DIAS_CURTOS, MESES_LONGOS } from "../utils";

const FILTROS: { label: string; kind: EventKind | null }[] = [
  { label: "Tudo", kind: null },
  { label: "Sábado", kind: "sabado" },
  { label: "PGs", kind: "pg" },
  { label: "Eventos", kind: "evento" },
];

const FACES = ["#F5F0E6", "#5BC0EB", "#FFD23F"];
/** Cor do bloco de data por tipo (o kicker usa a mesma cor). */
const COR: Record<string, string> = { sabado: "var(--lime)", pg: "var(--violet)", evento: "var(--coral)" };

export default function Agenda() {
  const s = useAppState();
  const [day, setDay] = useState<number | null>(null);
  const [filtro, setFiltro] = useState<EventKind | null>(null);

  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      return d;
    });
  }, []);

  const weekdayOrder = (wd: number) => (wd - days[0].getDay() + 7) % 7;
  const events = s.events
    .filter((e) => (filtro ? e.kind === filtro : true))
    .filter((e) => (day === null ? true : e.weekday === day))
    .sort((a, b) => weekdayOrder(a.weekday) - weekdayOrder(b.weekday));

  return (
    <main className="page with-nav">
      <header style={{ padding: "18px 18px 8px" }}>
        <div className="eyebrow">{MESES_LONGOS[days[0].getMonth()]}</div>
        <h1 className="title-xl">Agenda</h1>
      </header>

      <div className="row" style={{ gap: 6, padding: "8px 18px 12px" }} role="group" aria-label="Dias da semana">
        {days.map((d) => {
          const wd = d.getDay();
          const on = day === wd;
          const has = s.events.some((e) => e.weekday === wd);
          return (
            <button
              key={wd}
              type="button"
              aria-pressed={on}
              aria-label={`${DIAS_CURTOS[wd]}, dia ${d.getDate()}${has ? ", tem evento" : ""}`}
              onClick={() => setDay(on ? null : wd)}
              className="pr"
              style={{
                flex: 1, minWidth: 0, height: 68, border: `1px solid ${on ? "var(--lime)" : "var(--border)"}`, borderRadius: 18, background: on ? "var(--lime)" : "var(--surface)",
                color: on ? "var(--on-lime)" : "var(--text)", display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center", gap: 2, padding: 0,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600 }}>{DIAS_CURTOS[wd]}</span>
              <span style={{ fontWeight: 900, fontSize: 20, lineHeight: 1 }}>{d.getDate()}</span>
              <span style={{ width: 5, height: 5, borderRadius: 3, background: has ? (on ? "var(--on-lime)" : "var(--lime)") : "transparent" }} />
            </button>
          );
        })}
      </div>

      <div className="row hs" style={{ gap: 8, padding: "0 18px 14px", overflowX: "auto" }} role="group" aria-label="Filtros">
        {FILTROS.map((f) => (
          <button key={f.label} type="button" className="chip" aria-pressed={filtro === f.kind} onClick={() => setFiltro(f.kind)}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="px stack" style={{ gap: 12 }}>
        {events.length === 0 && (
          <p className="muted" style={{ textAlign: "center", padding: "24px 0" }}>
            Nada marcado {day !== null ? "nesse dia" : "com esse filtro"}.
          </p>
        )}
        {events.map((e) => {
          const isClass = e.href === "/sabado";
          const going = isClass ? classGoingCount(s) : e.going;
          const me = isClass ? s.classGoing : e.goingMe;
          const body = (
            <>
              <div style={{
                width: 64, minHeight: 72, flexShrink: 0, borderRadius: 20, background: COR[e.kind] ?? e.color, color: "var(--on-color)",
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "8px 0",
              }}>
                <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5 }}>{DIAS_CURTOS[e.weekday]}</span>
                <span style={{ fontWeight: 900, fontSize: 20, lineHeight: 1.05 }}>{e.time}</span>
              </div>
              <div className="grow">
                <div className="kicker" style={{ color: COR[e.kind] ?? "var(--lime)" }}>{e.kindLabel}</div>
                <div style={{ fontWeight: 800, fontSize: 17, marginTop: 2 }}>{e.title}</div>
                <div style={{ fontSize: 13, marginTop: 2 }} className="muted">{e.place}</div>
                <div className="row" style={{ gap: 6, marginTop: 8 }}>
                  <div className="faces" aria-hidden="true">
                    {FACES.slice(0, Math.min(3, going)).map((c) => (
                      <span key={c} className="avatar" style={{ width: 22, height: 22, background: c, borderWidth: 2, borderColor: "var(--surface)", marginRight: -8 }} />
                    ))}
                  </div>
                  <span style={{ fontSize: 12, color: "var(--text-3)", marginLeft: going ? 8 : 0 }}>{going === 0 ? "Ninguém confirmou ainda" : going === 1 ? "1 vai" : `${going} vão`}</span>
                </div>
              </div>
            </>
          );
          return (
            <div key={e.id} className="card sm" style={{ borderRadius: 24, padding: 10, display: "flex", gap: 14, alignItems: "stretch" }}>
              {e.href ? (
                <Link to={e.href} style={{ display: "flex", gap: 14, flex: 1, minWidth: 0, color: "inherit", textDecoration: "none" }}>
                  {body}
                </Link>
              ) : (
                <div style={{ display: "flex", gap: 14, flex: 1, minWidth: 0 }}>{body}</div>
              )}
              <button
                type="button"
                className={`pill sm ${me ? "on" : "outline"}`}
                style={{ alignSelf: "center", marginRight: 4 }}
                aria-pressed={me}
                aria-label={`${me ? "Vou" : "Marcar que vou"}: ${e.title}`}
                onClick={() => attempt(() => toggleEventGoing(e.id))}
              >
                {me ? "Vou" : "Vou?"}
              </button>
            </div>
          );
        })}
      </div>
    </main>
  );
}
