import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "./Avatar";
import { initials } from "../utils";

/** Números e conquistas do perfil (o meu e o de qualquer pessoa da Base). */
export interface StatsPerfil {
  lessonDays: number;
  saturdays: number;
  prayers: number;
  invites: number;
  verseMemorized: boolean;
  quarterComplete: boolean;
  rootPodiums: number;
}

/** Bloco do topo do perfil: foto, nome, @, PG e bio sobre o bloco violeta. */
export function PerfilBloco({ name, username, pg, bio, avatarColor, avatarUrl, coverUrl, action, tags }: {
  name: string; username?: string; pg?: string; bio?: string; avatarColor: string; avatarUrl?: string; coverUrl?: string;
  action?: ReactNode; tags?: { id: string; name: string; color: string }[];
}) {
  return (
    <section
      className="blk violet"
      style={{
        borderRadius: 32,
        background: coverUrl ? `linear-gradient(rgba(182,156,255,.78), var(--violet) 78%), center / cover url(${coverUrl})` : undefined,
      }}
    >
      <svg className="blk-shape" aria-hidden="true" width="200" height="200" viewBox="0 0 100 100" style={{ right: -60, top: -40, opacity: 0.18 }}>
        <rect x="6" y="6" width="88" height="88" rx="30" fill="none" stroke="#07110B" strokeWidth="12" />
      </svg>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", position: "relative" }}>
        <span style={{ borderRadius: 30, border: "4px solid #07110B", display: "inline-flex", overflow: "hidden", background: "#07110B" }}>
          <Avatar ini={initials(name)} color={avatarColor} image={avatarUrl} size={76} fontSize={28} label={`Foto de ${name}`} />
        </span>
        {action}
      </div>
      <h1 style={{ position: "relative", margin: "14px 0 0", fontWeight: 900, fontSize: 30, lineHeight: 1, letterSpacing: -1, overflowWrap: "anywhere" }}>{name}</h1>
      {(username || pg) && (
        <div style={{ position: "relative", fontSize: 15, fontWeight: 600, marginTop: 4 }}>
          {[username && `@${username}`, pg].filter(Boolean).join(" · ")}
        </div>
      )}
      {bio && <p style={{ position: "relative", margin: "8px 0 0", fontSize: 15, fontWeight: 500 }}>{bio}</p>}
      {tags && tags.length > 0 && (
        <div className="row" style={{ position: "relative", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
          {tags.map((t) => <span key={t.id} className="tag" style={{ background: "#07110B", color: t.color }}>{t.name}</span>)}
        </div>
      )}
    </section>
  );
}

export function NumerosPerfil({ s }: { s: StatsPerfil }) {
  const stats = [
    { v: s.lessonDays, l: "dias de lição", bg: "var(--lime)" },
    { v: s.saturdays, l: "sábados", bg: "var(--cream)" },
    { v: s.prayers, l: "orações", bg: "var(--coral)" },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
      {stats.map((st) => (
        <div key={st.l} style={{ padding: "14px 8px", borderRadius: 22, background: st.bg, color: "var(--on-color)", textAlign: "center" }}>
          <div style={{ fontWeight: 900, fontSize: 26, lineHeight: 1 }}>{st.v}</div>
          <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4 }}>{st.l}</div>
        </div>
      ))}
    </div>
  );
}

export function Conquistas({ s }: { s: StatsPerfil }) {
  const badges = [
    { t: "13", l: "Trimestre completo", bg: "var(--lime)", on: s.quarterComplete },
    { t: "1º", l: "Primeiro sábado", bg: "var(--cream)", on: s.saturdays >= 1 },
    { t: "+3", l: "Trouxe 3 amigos", bg: "var(--sky)", on: s.invites >= 3 },
    { t: "VM", l: "Verso memorizado", bg: "var(--sun)", on: s.verseMemorized },
    { t: "TOP", l: "Pódio do Base Root", bg: "var(--violet)", on: s.rootPodiums > 0 },
  ];
  return (
    <>
      <h2 style={{ margin: "6px 4px 0", fontWeight: 800, fontSize: 20 }}>Conquistas</h2>
      <ul style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: 0, margin: 0, listStyle: "none" }}>
        {badges.map((b) => (
          <li key={b.l} style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, borderRadius: 20, background: "var(--surface)", border: "1px solid var(--border)", opacity: b.on ? 1 : 0.45 }}>
            <span
              aria-hidden="true"
              style={{
                width: 44, height: 44, borderRadius: 15, background: b.on ? b.bg : "var(--surface-2)", color: b.on ? "var(--on-color)" : "var(--muted)",
                display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 15, flexShrink: 0,
              }}
            >
              {b.t}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25, minWidth: 0 }}>
              {b.l}<span className="sr-only">{b.on ? ", conquistada" : ", ainda não"}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Abas em pílula (Posts, Salvos, Testemunhos). */
export function Abas<T extends string>({ abas, aba, onChange, label }: { abas: readonly T[]; aba: T; onChange: (a: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} style={{ display: "flex", gap: 6, padding: 4, borderRadius: 22, background: "var(--surface)", border: "1px solid var(--border)", marginTop: 4 }}>
      {abas.map((a) => (
        <button
          key={a}
          type="button"
          role="tab"
          aria-selected={aba === a}
          onClick={() => onChange(a)}
          style={{
            flex: 1, minWidth: 0, height: 44, borderRadius: 18, border: 0, fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", padding: "0 4px",
            background: aba === a ? "var(--lime)" : "transparent", color: aba === a ? "var(--on-lime)" : "var(--muted)",
            transition: "background-color var(--d2) var(--e-out), color var(--d2) var(--e-out)",
          }}
        >
          {a}
        </button>
      ))}
    </div>
  );
}

/** Grade de posts do perfil (3 colunas). */
export function GradePosts({ posts, vazio }: { posts: { id: string; image?: string; bg?: string; overlay?: string; caption: string }[]; vazio: string }) {
  if (posts.length === 0) return <p className="muted small" style={{ textAlign: "center", padding: "24px 0" }}>{vazio}</p>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
      {posts.map((p) => (
        <Link
          key={p.id}
          to={`/#post-${p.id}`}
          aria-label={`Post${p.caption ? `: ${p.caption}` : " com foto"}`}
          className="pr"
          style={{
            aspectRatio: "1", borderRadius: 16, overflow: "hidden", padding: 8, display: "flex", alignItems: "flex-end",
            background: p.image ? `center / cover url(${p.image})` : p.bg || "var(--surface)", color: "var(--text)",
            fontSize: 11, fontWeight: 800, textDecoration: "none", textTransform: "uppercase", lineHeight: 1.05,
          }}
        >
          {!p.image && <span style={{ overflow: "hidden", maxHeight: "100%", whiteSpace: "pre-line" }}>{p.overlay || p.caption}</span>}
        </Link>
      ))}
    </div>
  );
}
