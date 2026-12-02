import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { getProfile, useAppState, type PublicProfile } from "../data/store";
import { fileUrl } from "../data/api";
import { Avatar } from "../components/Avatar";
import { BackButton } from "../components/BackButton";
import { Conquistas, NumerosPerfil } from "../components/Conquistas";
import { initials } from "../utils";

const ABAS = ["Publicações", "Testemunhos"] as const;

/** Perfil de outra pessoa da Base (abre ao tocar no nome ou na foto). */
export default function PerfilPublico() {
  const { id = "" } = useParams();
  const s = useAppState();
  const [p, setP] = useState<PublicProfile | null>(null);
  const [err, setErr] = useState("");
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Publicações");

  useEffect(() => {
    setP(null);
    setErr("");
    getProfile(id).then(setP).catch((e) => setErr(e instanceof Error ? e.message : "Não deu para abrir o perfil."));
  }, [id]);

  if (id === s.user.id) return <Navigate to="/perfil" replace />;

  const posts = s.posts.filter((x) => x.authorId === id && (aba === "Publicações" || x.tag === "Testemunho"));
  const cover = fileUrl(p?.coverUrl);

  return (
    <main className="page with-nav">
      <div style={{ height: 120, background: cover ? `center / cover url(${cover})` : "var(--surface-2)", position: "relative" }}>
        <span style={{ position: "absolute", top: 12, left: 12 }}><BackButton dark /></span>
      </div>

      <div className="px">
        {err && <p className="muted" style={{ marginTop: 16 }}>{err}</p>}
        {!p && !err && <p className="muted small" style={{ marginTop: 16 }} aria-busy="true">Carregando...</p>}
        {p && (
          <>
            <div style={{ position: "relative", zIndex: 1, marginTop: -48, width: 96, height: 96, borderRadius: 48, border: "5px solid var(--bg)", overflow: "hidden", background: "var(--bg)" }}>
              <Avatar ini={initials(p.nickname)} color={p.avatarColor} image={fileUrl(p.avatarUrl)} size={86} fontSize={30} label={`Foto de ${p.nickname}`} />
            </div>
            <h1 className="title-l" style={{ marginTop: 10 }}>{p.nickname}</h1>
            {p.pg && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{p.pg}</div>}
            {p.tags.length > 0 && (
              <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {p.tags.map((t) => <span key={t.id} className="tag" style={{ background: t.color, color: "var(--on-lime)" }}>{t.name}</span>)}
              </div>
            )}
            {p.bio && <p style={{ margin: "10px 0 0", fontSize: 14 }}>{p.bio}</p>}
            {p.stats.points > 0 && <span className="tag lime" style={{ display: "inline-block", marginTop: 10 }}>{p.stats.points} pontos nos quizzes</span>}

            <NumerosPerfil s={p.stats} />
            <Conquistas s={p.stats} />

            <div role="tablist" aria-label="Publicações" className="row" style={{ gap: 0, marginTop: 20, borderBottom: "1px solid var(--line)" }}>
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
                <p className="muted small" style={{ textAlign: "center", padding: "24px 0" }}>Nada por aqui ainda.</p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4, padding: "4px 0 16px" }}>
                  {posts.map((x) => (
                    <Link
                      key={x.id}
                      to={`/#post-${x.id}`}
                      aria-label={`Post${x.caption ? `: ${x.caption}` : " com foto"}`}
                      style={{
                        aspectRatio: "1", borderRadius: 8, overflow: "hidden", padding: 8, display: "flex", alignItems: "flex-end",
                        background: x.image ? `center / cover url(${x.image})` : x.bg ?? "var(--surface)", color: "var(--text)",
                        fontSize: 11, fontWeight: 700, textDecoration: "none",
                      }}
                    >
                      {!x.image && <span style={{ overflow: "hidden", maxHeight: "100%" }}>{x.overlay ?? x.caption}</span>}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
