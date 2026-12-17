/**
 * /admin/membros — Membros e cargos (só Diretor).
 * Cargo = tags de sistema (Diretoria, Coordenador, Professor); sem nenhuma = Jovem.
 * O servidor confere de novo: só Diretor troca, e o último Diretor não sai.
 */
import { useCallback, useEffect, useState } from "react";
import { BackButton } from "../../components/BackButton";
import { Modal } from "../../components/Modal";
import { attempt } from "../../components/Toast";
import { callServer, onTopics, useAppState } from "../../data/store";
import "./admin.css";

type Cargo = "diretor" | "coordenador" | "professor" | "jovem";
type Membro = { id: string; name: string; pg: string; avatarColor: string; avatarUrl: string | null; cargo: Cargo; saturdays: number; phoneDirector: boolean };

const ROLE: Record<Cargo, { label: string; fem: string; bg: string; fg: string }> = {
  diretor: { label: "DIRETOR", fem: "Diretor(a)", bg: "#C6F432", fg: "#07110B" },
  coordenador: { label: "COORDENADOR", fem: "Coordenador(a)", bg: "#B69CFF", fg: "#07110B" },
  professor: { label: "PROFESSOR", fem: "Professor(a)", bg: "#5BC0EB", fg: "#07110B" },
  jovem: { label: "JOVEM", fem: "Jovem", bg: "#172A1F", fg: "#C9D6CC" },
};
const FILTERS: [string, Cargo | null][] = [["Todos", null], ["Direção", "diretor"], ["Coordenadores", "coordenador"], ["Professores", "professor"], ["Jovens", "jovem"]];
const ini = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "?";

export default function Membros() {
  const s = useAppState();
  const [list, setList] = useState<Membro[] | null>(null);
  const [f, setF] = useState<Cargo | null>(null);
  const [pick, setPick] = useState<Membro | null>(null);
  const load = useCallback(() => {
    callServer<Membro[]>("membersCargos").then(setList).catch(() => setList([]));
  }, []);
  useEffect(() => {
    load();
    return onTopics((t) => {
      if (t.includes("*") || t.includes("members")) load();
    });
  }, [load]);

  if (s.user.cargo !== "diretor")
    return (
      <main className="page with-nav adm">
        <BackButton fallback="/admin" />
        <h1 className="title-l">Membros e cargos</h1>
        <p className="muted">Só o Diretor troca cargos.</p>
      </main>
    );

  const all = list ?? [];
  const n = (c: Cargo) => all.filter((m) => m.cargo === c).length;
  const shown = all.filter((m) => !f || m.cargo === f);

  return (
    <main className="page with-nav adm">
      <header className="row adm-head">
        <BackButton fallback="/admin" />
        <div className="grow">
          <small className="adm-k">ADMIN · DIREÇÃO</small>
          <h1>Membros e cargos</h1>
        </div>
      </header>
      <div className="mb-counts">
        <div className="mb-count" style={{ background: "#F5F0E6" }}><b>{all.length}</b><small>membros</small></div>
        <div className="mb-count" style={{ background: "#C6F432" }}><b>{n("diretor") + n("coordenador")}</b><small>liderança</small></div>
        <div className="mb-count" style={{ background: "#5BC0EB" }}><b>{n("professor")}</b><small>professores</small></div>
      </div>
      <div className="mb-filters" role="group" aria-label="Filtrar por cargo">
        {FILTERS.map(([label, c]) => (
          <button key={label} type="button" aria-pressed={f === c} onClick={() => setF(c)}>{label}</button>
        ))}
      </div>
      {list === null ? (
        <p className="muted">Carregando…</p>
      ) : (
        <div className="mb-list">
          {shown.map((m) => (
            <div key={m.id} className="mb-row">
              <span className="mb-av" style={{ background: m.avatarColor, backgroundImage: m.avatarUrl ? `url(${m.avatarUrl})` : undefined }}>{m.avatarUrl ? "" : ini(m.name)}</span>
              <span className="grow">
                <b>{m.name}</b>
                <small>{m.pg ? `PG ${m.pg.replace(/^PG\s+/i, "")}` : "Sem PG"} · {m.saturdays} {m.saturdays === 1 ? "sábado" : "sábados"}</small>
              </span>
              <button type="button" className="mb-role pr" style={{ background: ROLE[m.cargo].bg, color: ROLE[m.cargo].fg }} aria-label={`Cargo de ${m.name}: ${m.cargo}. Toque pra trocar`} onClick={() => setPick(m)}>
                {ROLE[m.cargo].label}
              </button>
            </div>
          ))}
          {!shown.length && <p className="muted" style={{ padding: 16, margin: 0 }}>Ninguém com esse cargo.</p>}
        </div>
      )}
      <p className="adm-note">Toque no cargo pra trocar. Diretor vê tudo no Admin; coordenador e professor veem o sábado e o próprio PG; jovem não vê o Admin.</p>
      {pick && <TrocarCargo m={pick} onClose={() => setPick(null)} onDone={load} />}
    </main>
  );
}

function TrocarCargo({ m, onClose, onDone }: { m: Membro; onClose: () => void; onDone: () => void }) {
  const [sel, setSel] = useState<Cargo>(m.cargo);
  const [busy, setBusy] = useState(false);
  const first = m.name.split(" ")[0];
  return (
    <Modal title={`Cargo de ${first}`} onClose={onClose}>
      <div className="mb-pick" role="radiogroup" aria-label="Cargo">
        {(Object.keys(ROLE) as Cargo[]).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={sel === c} aria-pressed={sel === c} onClick={() => setSel(c)}>
            <i style={{ background: ROLE[c].bg, border: c === "jovem" ? "1px solid var(--muted)" : 0 }} /> {ROLE[c].fem}
          </button>
        ))}
      </div>
      {m.phoneDirector && <p className="small muted" style={{ margin: "10px 0 0" }}>O telefone de {first} está nas configurações da Diretoria: ao entrar, volta a ser Diretor.</p>}
      <button
        type="button"
        className="cta"
        style={{ marginTop: 14 }}
        disabled={busy || sel === m.cargo}
        onClick={() => {
          if (!confirm(`Mudar o cargo de ${m.name} para ${ROLE[sel].fem}?`)) return;
          setBusy(true);
          attempt(async () => {
            await callServer("setCargo", { accountId: m.id, cargo: sel });
            onDone();
            onClose();
          }, "Cargo trocado").finally(() => setBusy(false));
        }}
      >
        Confirmar
      </button>
    </Modal>
  );
}
