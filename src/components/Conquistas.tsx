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

export function NumerosPerfil({ s }: { s: StatsPerfil }) {
  const stats = [
    { v: s.lessonDays, l: "dias de lição", c: "var(--lime)" },
    { v: s.saturdays, l: "sábados na classe", c: "var(--text)" },
    { v: s.prayers, l: "orações", c: "var(--sand)" },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 16 }}>
      {stats.map((st) => (
        <div key={st.l} className="card sm" style={{ padding: "12px 8px", textAlign: "center" }}>
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 22, color: st.c }}>{st.v}</div>
          <div style={{ fontSize: 11, marginTop: 2 }} className="muted">{st.l}</div>
        </div>
      ))}
    </div>
  );
}

export function Conquistas({ s }: { s: StatsPerfil }) {
  const badges = [
    { t: "13", l: "Trimestre completo", bg: "#C8F169", on: s.quarterComplete },
    { t: "1º", l: "Primeiro sábado", bg: "#F2EAD9", on: s.saturdays >= 1 },
    { t: "+3", l: "Trouxe 3 amigos", bg: "#9FD4B0", on: s.invites >= 3 },
    { t: "VM", l: "Verso memorizado", bg: "#E6C99A", on: s.verseMemorized },
    { t: "TOP", l: "Pódio do Base Root", bg: "#B49CF0", on: s.rootPodiums > 0 },
  ];
  return (
    <>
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
    </>
  );
}
