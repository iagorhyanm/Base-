import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { getProfile, useAppState, type PublicProfile } from "../data/store";
import { fileUrl } from "../data/api";
import { BackButton } from "../components/BackButton";
import { Abas, Conquistas, GradePosts, NumerosPerfil, PerfilBloco } from "../components/Conquistas";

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

  return (
    <main className="page with-nav" style={{ paddingTop: 14 }}>
      <div className="stack" style={{ gap: 12, padding: "0 14px" }}>
        {err && (
          <>
            <BackButton />
            <p className="muted">{err}</p>
          </>
        )}
        {!p && !err && <p className="muted small" aria-busy="true">Carregando...</p>}
        {p && (
          <>
            <PerfilBloco
              name={p.nickname}
              pg={p.pg}
              bio={p.bio}
              avatarColor={p.avatarColor}
              avatarUrl={fileUrl(p.avatarUrl)}
              coverUrl={fileUrl(p.coverUrl)}
              tags={p.tags}
              action={<BackButton dark />}
            />
            <NumerosPerfil s={p.stats} />
            {p.stats.points > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 24, background: "var(--surface)", border: "1px solid var(--border)" }}>
                <span style={{ fontWeight: 900, fontSize: 26, color: "var(--lime)" }}>{p.stats.points.toLocaleString("pt-BR")}</span>
                <span style={{ fontWeight: 700, fontSize: 15 }}>pontos nos quizzes</span>
              </div>
            )}
            <Conquistas s={p.stats} />
            <Abas abas={ABAS} aba={aba} onChange={setAba} label="Publicações" />
            <div role="tabpanel" aria-label={aba}>
              <GradePosts posts={posts} vazio="Nada por aqui ainda." />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
