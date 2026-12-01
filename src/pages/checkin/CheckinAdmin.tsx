import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Crosshair, Download, Monitor, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { callServer, onCheckinChange } from "../../data/store";
import { BackButton } from "../../components/BackButton";
import { Switch } from "../../components/Switch";
import { attempt, toast } from "../../components/Toast";
import { MapPicker } from "./MapPicker";
import {
  type Attempt, type CheckinCode, distanciaTexto, fromInputs, hora, LOCAL_PADRAO, RESULTADO, resumoHorario, STATUS, toDateInput, toTimeInput,
} from "./common";

type Form = {
  id?: string;
  name: string;
  points: number;
  lat: number;
  lng: number;
  radius: number;
  placeLabel: string;
  date: string;
  start: string;
  end: string;
  oncePerPerson: boolean;
  rotate: boolean;
  late: boolean;
  lateTime: string;
  latePoints: number;
};

function proximoSabado() {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return toDateInput(d.getTime());
}

const novoForm = (): Form => ({
  name: "Escola Sabatina · sábado", points: 50, ...LOCAL_PADRAO, radius: 150, placeLabel: "Comunidade 21",
  date: proximoSabado(), start: "08:30", end: "10:30", oncePerPerson: true, rotate: true, late: false, lateTime: "09:15", latePoints: 25,
});

const formDe = (c: CheckinCode): Form => ({
  id: c.id, name: c.name, points: c.points, lat: c.lat, lng: c.lng, radius: c.radius, placeLabel: c.placeLabel,
  date: toDateInput(c.startsAt), start: toTimeInput(c.startsAt), end: toTimeInput(c.endsAt),
  oncePerPerson: c.oncePerPerson, rotate: c.rotate, late: !!c.lateAfter, lateTime: c.lateAfter ? toTimeInput(c.lateAfter) : "09:15",
  latePoints: c.latePoints ?? Math.round(c.points / 2),
});

/** Liderança: criar QR Codes de check-in e ver quem chegou. */
export default function CheckinAdmin() {
  const navigate = useNavigate();
  const [codes, setCodes] = useState<CheckinCode[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const load = useCallback(() => callServer<CheckinCode[]>("checkinCodes").then(setCodes).catch(() => setCodes([])), []);
  useEffect(() => {
    load();
    return onCheckinChange(load);
  }, [load]);
  useEffect(() => {
    if (codes && codes.length === 0 && !form) setForm(novoForm());
  }, [codes, form]);

  const selected = codes?.find((c) => c.id === sel) ?? null;

  return (
    <div className="root-wide" style={{ display: "flex", flexDirection: "column" }}>
      <header className="row" style={{ flexWrap: "wrap", gap: 16, padding: "16px 28px", borderBottom: "1px solid var(--line)" }}>
        <BackButton fallback="/perfil" />
        <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 24, letterSpacing: -0.5 }}>BASE <span style={{ fontSize: 12, color: "var(--lime)" }}>21</span></span>
        <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-2)" }}>Liderança · Check-in QR</span>
        <span className="grow" />
        <button type="button" className="pill lime" onClick={() => { setSel(null); setForm(novoForm()); }}>
          <Plus size={18} aria-hidden="true" /> Novo QR Code
        </button>
      </header>

      <div style={{ flex: 1, display: "flex", flexWrap: "wrap" }}>
        <aside aria-label="QR Codes criados" style={{ flex: "1 1 280px", maxWidth: 380, padding: 20, borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="eyebrow" style={{ fontSize: 12 }}>Seus QR Codes</span>
            <span className="small muted">{codes?.length ?? 0}</span>
          </div>
          {codes === null && <p className="muted">Carregando...</p>}
          {codes?.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => { setSel(c.id); setForm(null); }}
              aria-pressed={sel === c.id}
              style={{
                textAlign: "left", padding: 14, borderRadius: 16, color: "var(--text)", display: "flex", flexDirection: "column", gap: 6,
                background: sel === c.id ? "var(--surface-2)" : "var(--surface)", border: `1.5px solid ${sel === c.id ? "var(--lime)" : "transparent"}`,
              }}
            >
              <span className="row" style={{ justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontWeight: 800, fontSize: 15 }}>{c.name}</span>
                <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 8px", borderRadius: 10, background: STATUS[c.status].bg, color: "var(--on-lime)", whiteSpace: "nowrap" }}>{STATUS[c.status].label}</span>
              </span>
              <span className="small muted">{resumoHorario(c)} · {c.placeLabel} · {c.radius} m</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--lime)" }}>+{c.points} pts · {c.count} {c.count === 1 ? "check-in" : "check-ins"}</span>
            </button>
          ))}
        </aside>

        <main style={{ flex: "999 1 560px", minWidth: 0, padding: "24px 32px", display: "flex", flexDirection: "column", gap: 18 }}>
          {form ? (
            <Formulario
              form={form}
              setForm={setForm}
              onSaved={async (id, open) => {
                await load();
                setForm(null);
                setSel(id);
                if (open) navigate(`/checkin/exibir/${id}`);
              }}
            />
          ) : selected ? (
            <Relatorio code={selected} onEdit={() => setForm(formDe(selected))} onDeleted={async () => { setSel(null); await load(); }} />
          ) : (
            <p className="muted">Escolha um QR Code na lista ou crie um novo.</p>
          )}
        </main>
      </div>
    </div>
  );
}

function Formulario({ form, setForm, onSaved }: { form: Form; setForm: (f: Form) => void; onSaved: (id: string, open: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const padrao = [10, 25, 50, 100].includes(form.points);

  const salvar = (draft: boolean) => {
    const startsAt = fromInputs(form.date, form.start);
    const endsAt = fromInputs(form.date, form.end);
    setBusy(true);
    attempt(async () => {
      const r = await callServer<{ id: string }>("checkinCodeSave", {
        id: form.id, name: form.name, points: form.points, lat: form.lat, lng: form.lng, radius: form.radius, placeLabel: form.placeLabel,
        startsAt, endsAt, oncePerPerson: form.oncePerPerson, rotate: form.rotate,
        lateAfter: form.late ? fromInputs(form.date, form.lateTime) : null, latePoints: form.late ? form.latePoints : null, draft,
      });
      await onSaved(r.id, !draft);
    }, draft ? "Rascunho salvo" : "QR Code gerado").finally(() => setBusy(false));
  };

  return (
    <>
      <h1 style={{ margin: 0, fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 28, letterSpacing: -0.5 }}>{form.id ? "EDITAR QR CODE" : "NOVO QR CODE"}</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        <div>
          <label htmlFor="ck-nome" className="label">Nome do check-in</label>
          <input id="ck-nome" className="field" value={form.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Pontos</legend>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {[10, 25, 50, 100].map((v) => (
              <button key={v} type="button" aria-pressed={form.points === v} onClick={() => set("points", v)} style={{ minWidth: 60, height: 48, borderRadius: 12, border: `1.5px solid ${form.points === v ? "var(--lime)" : "var(--line)"}`, background: form.points === v ? "var(--lime)" : "var(--surface)", color: form.points === v ? "var(--on-lime)" : "var(--text)", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 18 }}>
                {v}
              </button>
            ))}
            <label className="row" style={{ gap: 6 }}>
              <span className="sr-only">Outro valor de pontos</span>
              <input type="number" min={1} max={1000} className="field" placeholder="Outro" value={padrao ? "" : form.points} onChange={(e) => set("points", Math.max(1, Number(e.target.value) || 0))} style={{ width: 96, height: 48, padding: "0 10px" }} />
            </label>
          </div>
        </fieldset>
      </div>

      <div className="row" style={{ flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="label" style={{ margin: 0 }}>Onde vale</span>
          <MapPicker lat={form.lat} lng={form.lng} radius={form.radius} onMove={(lat, lng) => setForm({ ...form, lat, lng })} />
          <div className="row" style={{ gap: 12 }}>
            <label htmlFor="raio" style={{ fontSize: 13, color: "var(--text-3)", whiteSpace: "nowrap" }}>Raio</label>
            <input id="raio" type="range" min={50} max={500} step={25} value={form.radius} onChange={(e) => set("radius", Number(e.target.value))} style={{ flex: 1, accentColor: "var(--lime)" }} />
            <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 18, minWidth: 64, textAlign: "right" }}>{form.radius} m</span>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="pill outline sm"
              disabled={locating}
              onClick={() => {
                if (!navigator.geolocation) return toast("Este aparelho não informa a localização.");
                setLocating(true);
                navigator.geolocation.getCurrentPosition(
                  (p) => { setForm({ ...form, lat: p.coords.latitude, lng: p.coords.longitude }); setLocating(false); },
                  () => { toast("Não deu para pegar sua localização. Libere o acesso à localização."); setLocating(false); },
                  { enableHighAccuracy: true, timeout: 10_000 },
                );
              }}
            >
              <Crosshair size={16} aria-hidden="true" /> {locating ? "Pegando..." : "Usar minha localização atual"}
            </button>
            <label className="row grow" style={{ gap: 6, minWidth: 180 }}>
              <span className="small muted" style={{ whiteSpace: "nowrap" }}>Nome do local</span>
              <input className="field" value={form.placeLabel} maxLength={80} onChange={(e) => set("placeLabel", e.target.value)} style={{ height: 40, padding: "0 10px" }} />
            </label>
          </div>
        </div>

        <div style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 12 }}>
          <span className="label" style={{ margin: 0 }}>Quando vale</span>
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 8 }}>
            <label className="small muted" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Dia
              <input type="date" className="field" value={form.date} onChange={(e) => set("date", e.target.value)} style={{ height: 44, padding: "0 8px" }} />
            </label>
            <label className="small muted" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Das
              <input type="time" className="field" value={form.start} onChange={(e) => set("start", e.target.value)} style={{ height: 44, padding: "0 8px" }} />
            </label>
            <label className="small muted" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Até
              <input type="time" className="field" value={form.end} onChange={(e) => set("end", e.target.value)} style={{ height: 44, padding: "0 8px" }} />
            </label>
          </div>
          <span className="label" style={{ margin: "4px 0 0" }}>Regras</span>
          <div className="list-box">
            <Switch checked={form.oncePerPerson} onChange={(v) => set("oncePerPerson", v)}>
              <span style={{ display: "block", fontWeight: 700 }}>Uma vez por pessoa</span>
              <span className="small muted">Cada jovem só pontua uma vez nesse QR</span>
            </Switch>
            <div style={{ borderTop: "1px solid var(--line)" }}>
              <Switch checked={form.rotate} onChange={(v) => set("rotate", v)}>
                <span style={{ display: "block", fontWeight: 700 }}>QR muda a cada 30 s</span>
                <span className="small muted">Evita que alguém mande foto do QR pra quem não veio</span>
              </Switch>
            </div>
            <div style={{ borderTop: "1px solid var(--line)" }}>
              <Switch checked={form.late} onChange={(v) => set("late", v)}>
                <span style={{ display: "block", fontWeight: 700 }}>Pontos menores pra quem chegar atrasado</span>
                <span className="small muted">Depois do horário abaixo, vale menos</span>
              </Switch>
            </div>
          </div>
          {form.late && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label className="small muted" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Atrasado depois de
                <input type="time" className="field" value={form.lateTime} onChange={(e) => set("lateTime", e.target.value)} style={{ height: 44, padding: "0 8px" }} />
              </label>
              <label className="small muted" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Pontos com atraso
                <input type="number" min={1} className="field" value={form.latePoints} onChange={(e) => set("latePoints", Math.max(1, Number(e.target.value) || 1))} style={{ height: 44, padding: "0 8px" }} />
              </label>
            </div>
          )}
        </div>
      </div>

      <div className="row" style={{ justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="pill outline" style={{ minHeight: 52 }} disabled={busy} onClick={() => salvar(true)}>Salvar rascunho</button>
        <button type="button" className="pill lime" style={{ minHeight: 52, padding: "0 26px" }} disabled={busy} onClick={() => salvar(false)}>Gerar QR Code</button>
      </div>
    </>
  );
}

function Relatorio({ code, onEdit, onDeleted }: { code: CheckinCode; onEdit: () => void; onDeleted: () => Promise<void> }) {
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [verRecusas, setVerRecusas] = useState(false);
  const load = useCallback(
    () => callServer<{ attempts: Attempt[] }>("checkinReport", { codeId: code.id }).then((r) => setAttempts(r.attempts)).catch(() => setAttempts([])),
    [code.id],
  );
  useEffect(() => {
    load();
    return onCheckinChange(load);
  }, [load]);

  const ok = (attempts ?? []).filter((a) => a.result === "ok");
  const recusas = (attempts ?? []).filter((a) => a.result !== "ok");

  const exportar = () => {
    const linhas = [["Nome", "Data", "Hora", "Resultado", "Pontos", "Distância (m)"]];
    for (const a of attempts ?? []) {
      const d = new Date(a.at);
      linhas.push([a.name, d.toLocaleDateString("pt-BR"), d.toLocaleTimeString("pt-BR"), RESULTADO[a.result], String(a.points), a.distance === null ? "" : String(a.distance)]);
    }
    const csv = "﻿" + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `checkin-${code.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
        <h1 className="grow" style={{ margin: 0, fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 28, letterSpacing: -0.5 }}>{code.name}</h1>
        <span style={{ fontSize: 12, fontWeight: 800, padding: "4px 10px", borderRadius: 10, background: STATUS[code.status].bg, color: "var(--on-lime)" }}>{STATUS[code.status].label}</span>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {resumoHorario(code)} · {code.placeLabel} · raio {code.radius} m · +{code.points} pts
        {code.lateAfter ? ` (+${code.latePoints} depois das ${hora(code.lateAfter)})` : ""} · {code.rotate ? "QR muda a cada 30 s" : "QR fixo"}
      </p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {code.status !== "rascunho" && (
          <Link to={`/checkin/exibir/${code.id}`} className="pill lime"><Monitor size={18} aria-hidden="true" /> Exibir QR</Link>
        )}
        {code.status !== "rascunho" && (
          <Link to={`/checkin/imprimir/${code.id}`} target="_blank" className="pill outline"><Printer size={18} aria-hidden="true" /> Versão pra imprimir</Link>
        )}
        <button type="button" className="pill outline" onClick={onEdit}><Pencil size={16} aria-hidden="true" /> Editar</button>
        <button type="button" className="pill outline" onClick={exportar} disabled={!attempts?.length}><Download size={16} aria-hidden="true" /> Exportar CSV</button>
        <button
          type="button"
          className="pill outline"
          onClick={() => {
            if (!confirm(`Apagar o QR "${code.name}"? Os pontos já ganhos continuam.`)) return;
            attempt(async () => {
              await callServer("checkinCodeDelete", { id: code.id });
              await onDeleted();
            }, "QR Code apagado");
          }}
        >
          <Trash2 size={16} aria-hidden="true" /> Apagar
        </button>
      </div>

      <section className="card stack" style={{ gap: 8 }}>
        <div className="row" style={{ alignItems: "baseline", gap: 10 }}>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 36, color: "var(--lime)", lineHeight: 1 }}>{ok.length}</span>
          <span style={{ fontWeight: 700 }}>{ok.length === 1 ? "check-in feito" : "check-ins feitos"}</span>
        </div>
        {attempts === null && <p className="muted small">Carregando...</p>}
        {attempts && ok.length === 0 && <p className="muted small" style={{ margin: 0 }}>Ninguém fez check-in ainda.</p>}
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          {ok.map((a) => (
            <li key={a.id} className="row" style={{ gap: 10, fontSize: 14, minHeight: 32 }}>
              <span className="grow" style={{ fontWeight: 700 }}>{a.name}</span>
              <span className="muted">{hora(a.at)}</span>
              <span style={{ color: "var(--lime)", fontWeight: 800, minWidth: 48, textAlign: "right" }}>+{a.points}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card outline stack" style={{ gap: 8 }}>
        <button type="button" onClick={() => setVerRecusas(!verRecusas)} aria-expanded={verRecusas} className="row" style={{ background: "none", border: 0, color: "var(--text)", padding: 0, minHeight: 32, fontWeight: 700 }}>
          Tentativas recusadas ({recusas.length}) <span className="grow" /> {verRecusas ? "Esconder" : "Ver"}
        </button>
        {verRecusas && (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            {recusas.length === 0 && <li className="muted small">Nenhuma.</li>}
            {recusas.map((a) => (
              <li key={a.id} className="row" style={{ gap: 10, fontSize: 14, minHeight: 32 }}>
                <span className="grow">{a.name}</span>
                <span className="muted">{hora(a.at)}</span>
                <span style={{ color: "var(--sand)", fontWeight: 700 }}>
                  {RESULTADO[a.result]}{a.result === "longe" && a.distance !== null ? ` (${distanciaTexto(a.distance)})` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
