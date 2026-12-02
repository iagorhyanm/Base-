import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Search, Trash2 } from "lucide-react";
import { callServer, useAppState } from "../../data/store";
import { BackButton } from "../../components/BackButton";
import { Avatar } from "../../components/Avatar";
import { attempt, toast } from "../../components/Toast";
import { initials } from "../../utils";

type Pessoa = { id: string; name: string; city: string; bairro: string; pg: string; avatarColor: string };

/** Criar ou editar um grupo: nome e membros da Base. */
export default function GrupoEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useAppState().user;
  const [name, setName] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [people, setPeople] = useState<Pessoa[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    callServer<Pessoa[]>("memberDirectory").then(setPeople).catch(() => setPeople([]));
    if (id) {
      callServer<{ name: string; members: { id: string }[] }>("group", { id })
        .then((g) => {
          setName(g.name);
          setSel(new Set(g.members.map((m) => m.id)));
        })
        .catch(() => navigate("/grupos", { replace: true }));
    }
  }, [id, navigate]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (people ?? []).filter((p) => p.id !== me.id && (!t || `${p.name} ${p.city} ${p.bairro} ${p.pg}`.toLowerCase().includes(t)));
  }, [people, q, me.id]);

  const toggle = (pid: string) => {
    const n = new Set(sel);
    if (n.has(pid)) n.delete(pid);
    else n.add(pid);
    setSel(n);
  };

  return (
    <main className="page with-cta">
      <header className="topbar" style={{ paddingBottom: 16 }}>
        <BackButton fallback="/grupos" />
        <h1 className="title-l grow">{id ? "Editar grupo" : "Novo grupo"}</h1>
        {id && (
          <button
            type="button"
            className="icon-btn"
            aria-label="Apagar grupo"
            onClick={() => {
              if (!confirm(`Apagar o grupo "${name}" e todas as mensagens?`)) return;
              attempt(async () => {
                await callServer("groupDelete", { id });
                navigate("/grupos", { replace: true });
              }, "Grupo apagado");
            }}
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        )}
      </header>
      <div className="px stack">
        <div>
          <label htmlFor="nome-grupo" className="label">Nome do grupo</label>
          <input id="nome-grupo" className="field" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Professores, PG Centro, Louvor" />
        </div>
        <div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="label" style={{ margin: 0 }}>Membros</span>
            <span className="small muted">{[...sel].filter((s) => s !== me.id).length} escolhidos (você entra também)</span>
          </div>
          <label className="row" style={{ marginTop: 8, gap: 8, padding: "0 14px", borderRadius: 16, background: "var(--surface)", border: "1.5px solid var(--line)" }}>
            <Search size={18} color="var(--text-2)" aria-hidden="true" />
            <span className="sr-only">Buscar membro</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, cidade, bairro ou PG" style={{ flex: 1, height: 46, background: "transparent", border: 0, color: "var(--text)", fontSize: 16 }} />
          </label>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {people === null && <li className="muted">Carregando membros...</li>}
          {people && filtered.length === 0 && <li className="muted small">Ninguém encontrado.</li>}
          {filtered.map((p) => (
            <li key={p.id}>
              <label className="card sm row" style={{ gap: 12, cursor: "pointer", border: sel.has(p.id) ? "1.5px solid var(--lime)" : "1.5px solid transparent" }}>
                <input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} style={{ width: 22, height: 22, accentColor: "var(--lime)" }} />
                <Avatar ini={initials(p.name)} color={p.avatarColor} size={36} />
                <span className="grow">
                  <span style={{ display: "block", fontWeight: 700 }}>{p.name}</span>
                  <span className="small muted">{[p.bairro, p.city].filter(Boolean).join(", ")}{p.pg ? ` · ${p.pg}` : ""}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="cta-bar">
        <button
          type="button"
          className="cta"
          disabled={busy || !name.trim()}
          style={{ opacity: name.trim() ? 1 : 0.55 }}
          onClick={() => {
            if (!name.trim()) return toast("Dê um nome ao grupo.");
            setBusy(true);
            attempt(async () => {
              const r = await callServer<{ id: string }>("groupSave", { id, name, members: [...sel] });
              navigate(`/grupos/${r.id}`, { replace: true });
            }, id ? "Grupo atualizado" : "Grupo criado").finally(() => setBusy(false));
          }}
        >
          {id ? "Salvar grupo" : "Criar grupo"}
        </button>
      </div>
    </main>
  );
}
