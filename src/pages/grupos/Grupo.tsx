import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Send, Settings } from "lucide-react";
import { callServer, onGroupsChange } from "../../data/store";
import { BackButton } from "../../components/BackButton";
import { attempt } from "../../components/Toast";
import { clock } from "../../utils";
import { PersonAvatar } from "../../components/Avatar";

type GroupData = {
  id: string;
  name: string;
  canEdit: boolean;
  members: { id: string; name: string }[];
  messages: { id: string; device: string; mine: boolean; name: string; color: string; text: string; created: number }[];
};

/** Conversa de um grupo. */
export default function Grupo() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [g, setG] = useState<GroupData | null>(null);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const load = useCallback(
    () => callServer<GroupData>("group", { id }).then(setG).catch(() => navigate("/grupos", { replace: true })),
    [id, navigate],
  );
  useEffect(() => {
    load();
    return onGroupsChange(load);
  }, [load]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [g?.messages.length]);

  if (!g) return <main className="page px"><p className="muted" style={{ paddingTop: 40 }}>Carregando...</p></main>;

  return (
    <main style={{ display: "flex", flexDirection: "column", height: "var(--tela)" }}>
      <header className="topbar bordered">
        <BackButton fallback="/grupos" />
        <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, background: "var(--violet)", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 16, flexShrink: 0 }}>
          {g.name.trim().slice(0, 2).toUpperCase()}
        </span>
        <div className="grow">
          <h1 style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>{g.name}</h1>
          <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {g.members.length} {g.members.length === 1 ? "membro" : "membros"} · {g.members.map((m) => m.name.split(" ")[0]).join(", ")}
          </div>
        </div>
        {g.canEdit && (
          <Link to={`/grupos/${g.id}/editar`} className="icon-btn" aria-label="Editar grupo">
            <Settings size={20} aria-hidden="true" />
          </Link>
        )}
      </header>

      <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }} role="log" aria-label="Mensagens">
        {g.messages.length === 0 && <p className="muted small" style={{ textAlign: "center" }}>Nenhuma mensagem ainda. Manda um oi!</p>}
        {g.messages.map((m, i) => {
          const showName = !m.mine && g.messages[i - 1]?.name !== m.name;
          return (
            <div key={m.id} style={{ display: "flex", gap: 8, alignItems: "flex-end", alignSelf: m.mine ? "flex-end" : "flex-start", maxWidth: "86%" }}>
              {!m.mine && (
                <span style={{ width: 30, flexShrink: 0, alignSelf: "flex-start", marginTop: showName ? 16 : 0 }}>
                  {showName && <PersonAvatar id={m.device} name={m.name} color={m.color} size={30} fontSize={11} link />}
                </span>
              )}
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              {showName && <span style={{ fontSize: 11, fontWeight: 700, color: m.color, margin: "0 0 3px 4px" }}>{m.name}</span>}
              <div style={{ padding: "10px 14px", borderRadius: m.mine ? "20px 20px 6px 20px" : "20px 20px 20px 6px", fontSize: 15, lineHeight: 1.4, background: m.mine ? "var(--lime)" : "var(--surface-2)", color: m.mine ? "var(--on-lime)" : "var(--text)", overflowWrap: "anywhere" }}>
                {m.mine && <span className="sr-only">Você: </span>}
                {m.text}
              </div>
              <span className="muted" style={{ fontSize: 10, margin: "2px 6px 0", alignSelf: m.mine ? "flex-end" : "flex-start" }}>{clock(m.created)}</span>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form
        className="row"
        style={{ gap: 8, padding: "10px 16px calc(16px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--line)" }}
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          setText("");
          attempt(async () => {
            await callServer("groupSend", { id: g.id, text: t });
            await load();
          });
        }}
      >
        <label htmlFor="msg" className="sr-only">Mensagem</label>
        <input id="msg" className="field grow" style={{ height: 44, padding: "0 16px", borderRadius: 22, fontSize: 16 }} placeholder={`Mensagem para ${g.name}`} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button type="submit" className="icon-btn" aria-label="Enviar" style={{ background: "var(--lime)", color: "var(--on-lime)" }}>
          <Send size={20} aria-hidden="true" />
        </button>
      </form>
    </main>
  );
}
