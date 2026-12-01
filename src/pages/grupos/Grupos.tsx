import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Users } from "lucide-react";
import { callServer, onGroupsChange, useCan } from "../../data/store";
import { BackButton } from "../../components/BackButton";
import { timeAgo } from "../../utils";

type GroupItem = { id: string; name: string; members: number; canEdit: boolean; last: { name: string; text: string; created: number } | null };

/** Lista dos grupos de conversa de que a pessoa faz parte. */
export default function Grupos() {
  const podeCriar = useCan("grupos");
  const [groups, setGroups] = useState<GroupItem[] | null>(null);
  const load = useCallback(() => callServer<GroupItem[]>("groupsMine").then(setGroups).catch(() => setGroups([])), []);
  useEffect(() => {
    load();
    return onGroupsChange(load);
  }, [load]);

  return (
    <main className="page">
      <header className="topbar" style={{ paddingBottom: 16 }}>
        <BackButton />
        <h1 className="title-l grow">Grupos</h1>
        {podeCriar && (
          <Link to="/grupos/novo" className="pill lime sm">
            <Plus size={16} aria-hidden="true" /> Criar grupo
          </Link>
        )}
      </header>
      <div className="px stack" style={{ gap: 8 }}>
        {groups === null && <p className="muted">Carregando...</p>}
        {groups?.length === 0 && (
          <div className="card stack" style={{ alignItems: "center", textAlign: "center", gap: 10 }}>
            <Users size={32} color="var(--lime)" aria-hidden="true" />
            <p style={{ margin: 0, fontWeight: 700 }}>Você ainda não está em nenhum grupo.</p>
            <p className="small muted" style={{ margin: 0 }}>
              {podeCriar ? "Crie um grupo e adicione os membros da Base." : "Os professores e coordenadores vão te adicionar nos grupos da Base."}
            </p>
          </div>
        )}
        {groups?.map((g) => (
          <Link key={g.id} to={`/grupos/${g.id}`} className="card sm row" style={{ gap: 12 }}>
            <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 16, background: "var(--green)", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 16, flexShrink: 0 }}>
              {g.name.trim().slice(0, 2).toUpperCase()}
            </span>
            <span className="grow">
              <span style={{ display: "block", fontWeight: 800 }}>{g.name}</span>
              <span className="small muted" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {g.last ? `${g.last.name}: ${g.last.text}` : `${g.members} ${g.members === 1 ? "membro" : "membros"}`}
              </span>
            </span>
            {g.last && <span className="small muted">{timeAgo(g.last.created)}</span>}
          </Link>
        ))}
      </div>
    </main>
  );
}
