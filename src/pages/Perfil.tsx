import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, ChevronRight, LogOut, Pencil } from "lucide-react";
import { callServer, logout, updateProfile, useAppState } from "../data/store";
import { AVATAR_COLORS } from "../data/seed";
import { Abas, Conquistas, GradePosts, NumerosPerfil, PerfilBloco } from "../components/Conquistas";
import { Modal } from "../components/Modal";
import { attempt, toast } from "../components/Toast";
import { resizeImage } from "../utils";

const ABAS = ["Posts", "Salvos", "Testemunhos"] as const;

export default function Perfil() {
  const s = useAppState();
  const u = s.user;
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Posts");
  const [editing, setEditing] = useState(false);
  const [pts, setPts] = useState<{ quarterTotal: number; position: number } | null>(null);
  useEffect(() => {
    callServer<{ quarterTotal: number; position: number }>("myPoints").then(setPts).catch(() => setPts({ quarterTotal: u.points, position: 0 }));
  }, [u.points]);

  const posts = s.posts.filter((p) =>
    aba === "Posts" ? p.authorId === u.id : aba === "Salvos" ? p.saved : p.authorId === u.id && p.tag === "Testemunho",
  );

  return (
    <main className="page with-nav" style={{ paddingTop: 14 }}>
      <div className="stack" style={{ gap: 12, padding: "0 14px" }}>
        <PerfilBloco
          name={u.name}
          username={u.username}
          pg={u.pg}
          bio={u.bio}
          avatarColor={u.avatarColor}
          avatarUrl={u.avatarImage}
          coverUrl={u.coverImage}
          tags={u.tags}
          action={
            <button type="button" className="icon-btn pr" aria-label="Editar perfil" style={{ background: "#07110B", borderColor: "#07110B" }} onClick={() => setEditing(true)}>
              <Pencil size={20} aria-hidden="true" />
            </button>
          }
        />
        <NumerosPerfil s={u} />
        <Link to="/pontos" className="pr" style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 24, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)", textDecoration: "none" }}>
          <span style={{ fontWeight: 900, fontSize: 26, color: "var(--lime)" }}>{pts ? pts.quarterTotal.toLocaleString("pt-BR") : "..."}</span>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
            <span style={{ fontWeight: 700, fontSize: 15 }}>pontos no trimestre</span>
            {pts && pts.quarterTotal > 0 && <span style={{ fontSize: 13, color: "var(--muted)" }}>{pts.position}º lugar na Base</span>}
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
        <Conquistas s={u} />
        <Abas abas={ABAS} aba={aba} onChange={setAba} label="Conteúdo do perfil" />
        <div role="tabpanel" aria-label={aba}>
          <GradePosts posts={posts} vazio={aba === "Salvos" ? "Toque no marcador de um post para salvar." : "Nada por aqui ainda. Que tal postar algo?"} />
        </div>

              </div>

      {editing && <EditarPerfil onClose={() => setEditing(false)} />}
    </main>
  );
}

function EditarPerfil({ onClose }: { onClose: () => void }) {
  const s = useAppState();
  const u = s.user;
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    name: u.name, pg: u.pg, bio: u.bio, avatarColor: u.avatarColor, avatarImage: u.avatarImage, coverImage: u.coverImage,
    phone: u.phone, city: u.city, bairro: u.bairro, religion: u.religion,
  });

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
          <label htmlFor="nome" className="label">Nome</label>
          <input id="nome" className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </div>
        <div>
          <label htmlFor="tel" className="label">Telefone</label>
          <input id="tel" className="field" type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label htmlFor="cidade" className="label">Cidade</label>
            <input id="cidade" className="field" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          </div>
          <div>
            <label htmlFor="bairro" className="label">Bairro</label>
            <input id="bairro" className="field" value={f.bairro} onChange={(e) => setF({ ...f, bairro: e.target.value })} />
          </div>
        </div>
        <div>
          <label htmlFor="religiao" className="label">Igreja</label>
          <select id="religiao" className="field" value={f.religion} onChange={(e) => setF({ ...f, religion: e.target.value })}>
            <option value="adventista">Sou adventista</option>
            <option value="visita">Não sou adventista (visita)</option>
          </select>
        </div>
        <div>
          <label htmlFor="pg" className="label">Seu PG (opcional)</label>
          <input id="pg" className="field" value={f.pg} maxLength={40} onChange={(e) => setF({ ...f, pg: e.target.value })} placeholder="Nome do seu pequeno grupo" />
        </div>
        <div>
          <label htmlFor="bio" className="label">Bio</label>
          <textarea id="bio" rows={3} className="field" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        </div>
        <button type="submit" className="cta" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</button>
        <button type="button" className="pill outline" style={{ alignSelf: "center", color: "var(--sand)" }} onClick={() => confirm("Sair da sua conta neste aparelho?") && logout()}>
          <LogOut size={16} aria-hidden="true" /> Sair da conta
        </button>
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>{u.email}</p>
      </form>
    </Modal>
  );
}
