import { useState } from "react";
import { Link } from "react-router-dom";
import { Camera, ChevronRight, HandHeart, Pencil, Radio, Trophy } from "lucide-react";
import { setCoordinator, updateProfile, useAppState, useCoordinator } from "../data/store";
import { AVATAR_COLORS } from "../data/seed";
import { Avatar } from "../components/Avatar";
import { Modal } from "../components/Modal";
import { Switch } from "../components/Switch";
import { PinDialog } from "../components/PinDialog";
import { attempt, toast } from "../components/Toast";
import { initials, resizeImage } from "../utils";

const ABAS = ["Posts", "Salvos", "Testemunhos"] as const;

export default function Perfil() {
  const s = useAppState();
  const coord = useCoordinator();
  const u = s.user;
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Posts");
  const [editing, setEditing] = useState(false);
  const [askPin, setAskPin] = useState(false);

  const stats = [
    { v: u.lessonDays, l: "dias de lição", c: "var(--lime)" },
    { v: u.saturdays, l: "sábados na classe", c: "var(--text)" },
    { v: u.prayers, l: "orações", c: "var(--sand)" },
  ];
  const badges = [
    { t: "13", l: "Trimestre completo", bg: "#C8F169", on: u.quarterComplete },
    { t: "1º", l: "Primeiro sábado", bg: "#F2EAD9", on: u.saturdays >= 1 },
    { t: "+3", l: "Trouxe 3 amigos", bg: "#9FD4B0", on: u.invites >= 3 },
    { t: "VM", l: "Verso memorizado", bg: "#E6C99A", on: u.verseMemorized },
    { t: "TOP", l: "Pódio do Base Root", bg: "#B49CF0", on: u.rootPodiums > 0 },
  ];
  const posts = s.posts.filter((p) =>
    aba === "Posts" ? p.authorId === u.id : aba === "Salvos" ? p.saved : p.authorId === u.id && p.tag === "Testemunho",
  );

  return (
    <main className="page with-nav">
      <div style={{ height: 120, background: u.coverImage ? `center / cover url(${u.coverImage})` : "var(--surface-2)", position: "relative" }}>
        <button type="button" className="icon-btn dark" aria-label="Editar perfil" style={{ position: "absolute", top: 16, right: 16 }} onClick={() => setEditing(true)}>
          <Pencil size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="px">
        <div style={{ marginTop: -48, width: 96, height: 96, borderRadius: 48, border: "5px solid var(--bg)", overflow: "hidden" }}>
          <Avatar ini={initials(u.name)} color={u.avatarColor} image={u.avatarImage} size={86} fontSize={30} />
        </div>
        <h1 className="title-l" style={{ marginTop: 10 }}>{u.name}</h1>
        <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>@{u.username}{u.pg ? ` · ${u.pg}` : ""}</div>
        <p style={{ margin: "10px 0 0", fontSize: 14 }}>{u.bio}</p>
        {u.points > 0 && <span className="tag lime" style={{ display: "inline-block", marginTop: 10 }}>{u.points} pontos nos quizzes</span>}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 16 }}>
          {stats.map((st) => (
            <div key={st.l} className="card sm" style={{ padding: "12px 8px", textAlign: "center" }}>
              <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 22, color: st.c }}>{st.v}</div>
              <div style={{ fontSize: 11, marginTop: 2 }} className="muted">{st.l}</div>
            </div>
          ))}
        </div>

        <h2 className="h2" style={{ margin: "20px 0 10px" }}>Conquistas</h2>
        <ul className="row" style={{ gap: 10, overflowX: "auto", padding: 0, margin: 0, listStyle: "none", alignItems: "flex-start" }}>
          {badges.map((b) => (
            <li key={b.l} style={{ flexShrink: 0, width: 82, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, opacity: b.on ? 1 : 0.35 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 56, height: 56, borderRadius: 18, background: b.on ? b.bg : "var(--line)", color: "var(--on-lime)",
                  display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 16,
                }}
              >
                {b.t}
              </span>
              <span style={{ fontSize: 11, textAlign: "center", color: "var(--text-3)" }}>
                {b.l}<span className="sr-only">{b.on ? ", conquistada" : ", ainda não"}</span>
              </span>
            </li>
          ))}
        </ul>

        <div role="tablist" aria-label="Conteúdo do perfil" className="row" style={{ gap: 0, marginTop: 20, borderBottom: "1px solid var(--line)" }}>
          {ABAS.map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              onClick={() => setAba(a)}
              style={{
                flex: 1, minHeight: 44, border: 0, background: "transparent", fontSize: 13, fontWeight: 700,
                borderBottom: `2px solid ${aba === a ? "var(--lime)" : "transparent"}`, color: aba === a ? "var(--text)" : "var(--text-2)",
              }}
            >
              {a}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={aba}>
          {posts.length === 0 ? (
            <p className="muted small" style={{ textAlign: "center", padding: "24px 0" }}>
              {aba === "Salvos" ? "Toque no marcador de um post para salvar." : "Nada por aqui ainda. Que tal postar algo?"}
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4, padding: "4px 0 16px" }}>
              {posts.map((p) => (
                <Link
                  key={p.id}
                  to={`/#post-${p.id}`}
                  aria-label={`Post: ${p.caption}`}
                  style={{
                    aspectRatio: "1", borderRadius: 8, overflow: "hidden", padding: 8, display: "flex", alignItems: "flex-end",
                    background: p.image ? `center / cover url(${p.image})` : p.bg ?? "var(--surface)", color: "var(--text)",
                    fontSize: 11, fontWeight: 700, textDecoration: "none",
                  }}
                >
                  {!p.image && <span style={{ overflow: "hidden", maxHeight: "100%" }}>{p.overlay ?? p.caption}</span>}
                </Link>
              ))}
            </div>
          )}
        </div>

        <h2 className="h2" style={{ margin: "20px 0 10px" }}>Configurações</h2>
        <div className="list-box">
          <Switch checked={coord} onChange={(v) => { if (v) setAskPin(true); else { setCoordinator(false); toast("Modo coordenador desligado"); } }}>
            <span style={{ display: "block" }}>Modo coordenador</span>
            <span className="small muted">Libera o Painel Ao Vivo nesta aba</span>
          </Switch>
          {coord && (
            <Link to="/ao-vivo" className="list-row" style={{ color: "var(--text)", textDecoration: "none", borderTop: "1px solid var(--line)" }}>
              <span className="row"><Radio size={18} color="var(--live)" aria-hidden="true" /> Painel Ao Vivo</span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          )}
          {coord && (
            <Link to="/root" className="list-row" style={{ color: "var(--text)", textDecoration: "none", borderTop: "1px solid var(--line)" }}>
              <span className="row"><Trophy size={18} color="#B49CF0" aria-hidden="true" /> Base Root (quizzes no telão)</span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          )}
          <Link to="/oracao" className="list-row" style={{ color: "var(--text)", textDecoration: "none", borderTop: "1px solid var(--line)" }}>
            <span className="row"><HandHeart size={18} color="var(--sand)" aria-hidden="true" /> Mural de oração</span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {editing && <EditarPerfil onClose={() => setEditing(false)} />}
      {askPin && <PinDialog onClose={() => setAskPin(false)} />}
    </main>
  );
}

function EditarPerfil({ onClose }: { onClose: () => void }) {
  const s = useAppState();
  const u = s.user;
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({ name: u.name, pg: u.pg, bio: u.bio, avatarColor: u.avatarColor, avatarImage: u.avatarImage, coverImage: u.coverImage });

  const pick = (field: "avatarImage" | "coverImage", max: number) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const img = await resizeImage(file, max);
      setF((x) => ({ ...x, [field]: img }));
    } catch {
      toast("Não deu para abrir essa imagem.");
    }
  };

  return (
    <Modal title="Editar perfil" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          setSaving(true);
          attempt(async () => {
            await updateProfile({ ...f, name: f.name.trim() || u.name });
            onClose();
          }, "Perfil atualizado").finally(() => setSaving(false));
        }}
      >
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <label className="pill outline sm" style={{ cursor: "pointer" }}>
            <Camera size={16} aria-hidden="true" /> Foto do perfil
            <input type="file" accept="image/*" className="sr-only" onChange={pick("avatarImage", 320)} />
          </label>
          <label className="pill outline sm" style={{ cursor: "pointer" }}>
            <Camera size={16} aria-hidden="true" /> Capa
            <input type="file" accept="image/*" className="sr-only" onChange={pick("coverImage", 960)} />
          </label>
          {(f.avatarImage || f.coverImage) && (
            <button type="button" className="pill outline sm" onClick={() => setF({ ...f, avatarImage: undefined, coverImage: undefined })}>Tirar fotos</button>
          )}
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Cor do avatar</legend>
          <div className="row" style={{ gap: 8 }}>
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cor ${c}`}
                aria-pressed={f.avatarColor === c}
                onClick={() => setF({ ...f, avatarColor: c })}
                style={{ width: 44, height: 44, borderRadius: 22, background: c, border: f.avatarColor === c ? "3px solid var(--text)" : "3px solid transparent" }}
              />
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="nome" className="label">Apelido</label>
          <input id="nome" className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </div>
        <div>
          <label htmlFor="pg" className="label">PG</label>
          <select id="pg" className="field" value={f.pg} onChange={(e) => setF({ ...f, pg: e.target.value })}>
            {[...new Set([f.pg, ...s.pgs].filter(Boolean))].map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="bio" className="label">Bio</label>
          <textarea id="bio" rows={3} className="field" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        </div>
        <button type="submit" className="cta" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</button>
      </form>
    </Modal>
  );
}
