import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, X } from "lucide-react";
import { rootCall } from "../../data/store";
import { toast } from "../../components/Toast";
import { ANS, fmt, Letter, RootLogo, useCountdown, useRootGame } from "./common";

const big = { fontFamily: "var(--font-title)", fontWeight: 900 } as const;
const vibrate = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* sem suporte */
  }
};

/** Celular do jovem durante o Base Root. */
export default function RootJogar() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { game, error, reload } = useRootGame(gameId);
  const { secs, frac } = useCountdown(game);
  const [picked, setPicked] = useState<{ index: number; choice: number } | null>(null);
  const lastStatus = useRef("");

  // Vibra curto quando uma pergunta começa.
  useEffect(() => {
    const key = `${game?.status}:${game?.index}`;
    if (game?.status === "question" && lastStatus.current !== key) vibrate(40);
    if (game) lastStatus.current = key;
  }, [game]);

  if (error && !game) {
    return (
      <main className="px stack" style={{ minHeight: "var(--tela)", justifyContent: "center" }}>
        <p>{error}</p>
        <Link to="/" className="cta" style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Voltar pro feed</Link>
      </main>
    );
  }
  if (!game) return <main className="px" style={{ minHeight: "var(--tela)", display: "flex", alignItems: "center", justifyContent: "center" }}><RootLogo /></main>;

  const me = game.me;
  const q = game.question;
  const header = (
    <header className="row" style={{ justifyContent: "space-between" }}>
      <span style={{ fontSize: 14, fontWeight: 700, color: "inherit", opacity: 0.85 }}>
        {game.status === "lobby" ? game.title : game.status === "podium" || game.status === "ended" ? "Fim de jogo" : `Pergunta ${game.index + 1} de ${game.total}`}
      </span>
      <RootLogo size={18} />
      {me ? <span style={{ fontSize: 14, fontWeight: 800, padding: "6px 12px", borderRadius: 14, background: "rgba(0,0,0,0.25)" }}>{fmt(me.score)} pts</span> : <span style={{ width: 60 }} />}
    </header>
  );

  // Quem não entrou (só assistindo)
  if (!me && game.status !== "podium" && game.status !== "ended") {
    return (
      <main className="px stack" style={{ minHeight: "var(--tela)", paddingTop: 20, paddingBottom: 24 }}>
        {header}
        <div className="grow stack" style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
          <span style={{ ...big, fontSize: 26 }}>VOCÊ ESTÁ ASSISTINDO</span>
          <p className="muted" style={{ margin: 0 }}>{game.status === "question" ? "Dá para entrar quando esta pergunta acabar." : "Ainda dá tempo de entrar no jogo."}</p>
          {game.status !== "question" && (
            <button type="button" className="cta" onClick={() => rootCall("rootJoin", { gameId: game.id }).then(reload).catch((e) => toast(e.message))}>Quero jogar</button>
          )}
          <Link to="/" className="pill outline">Voltar pro feed</Link>
        </div>
      </main>
    );
  }

  if (game.status === "lobby") {
    return (
      <main className="px stack" style={{ minHeight: "var(--tela)", paddingTop: 20, paddingBottom: 24 }}>
        {header}
        <div className="grow stack" style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
          <span className="boom" style={{ width: 120, height: 120, borderRadius: 60, background: "var(--lime)", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Check size={64} strokeWidth={3} aria-hidden="true" />
          </span>
          <h1 style={{ ...big, margin: 0, fontSize: 32 }}>VOCÊ ESTÁ DENTRO!</h1>
          <p className="muted" style={{ margin: 0 }}>Olha o telão. O jogo começa já já, {me!.nickname}.</p>
          <p className="small muted" style={{ margin: 0 }}>{game.players.length} na sala</p>
        </div>
      </main>
    );
  }

  if (game.status === "question" && q) {
    const mine = game.myAnswer?.choice ?? (picked?.index === game.index ? picked.choice : undefined);
    const late = secs <= 5;
    const answer = async (choice: number) => {
      if (mine !== undefined) return;
      setPicked({ index: game.index, choice });
      vibrate(20);
      try {
        await rootCall("rootAnswer", { gameId: game.id, choice });
      } catch (e) {
        toast(e instanceof Error ? e.message : "Não deu para enviar.");
      }
      reload();
    };
    return (
      <main className="stack" style={{ minHeight: "var(--tela)", padding: "20px 16px 24px", gap: 14 }}>
        {header}
        <div style={{ height: 10, borderRadius: 5, background: "var(--line)", overflow: "hidden" }} aria-hidden="true">
          <div style={{ height: 10, width: `${frac * 100}%`, background: late ? "var(--root-orange)" : "var(--lime)", borderRadius: 5, transition: "width 0.2s linear" }} />
        </div>
        <div className="row" style={{ gap: 12 }}>
          <span role="timer" aria-label={`${secs} segundos`} style={{ width: 52, height: 52, borderRadius: 26, border: `3px solid ${late ? "var(--root-orange)" : "var(--lime)"}`, display: "flex", alignItems: "center", justifyContent: "center", ...big, fontSize: 22, flexShrink: 0 }}>{secs}</span>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700, lineHeight: 1.3 }}>{q.text}</h1>
        </div>
        {mine !== undefined ? (
          <div className="grow stack" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }} role="status">
            <span style={{ width: 120, height: 120, borderRadius: 30, background: ANS[mine], color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", ...big, fontSize: 56 }}>{"ABCD"[mine]}</span>
            <span style={{ ...big, fontSize: 26 }}>RESPOSTA ENVIADA</span>
            <span style={{ fontSize: 15, color: "var(--text-3)", maxWidth: 260, lineHeight: 1.4 }}>Olha o telão! O resultado aparece quando o tempo acabar.</span>
          </div>
        ) : secs === 0 ? (
          <div className="grow stack" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }} role="status">
            <span style={{ ...big, fontSize: 30, color: "var(--root-orange)" }}>TEMPO ESGOTADO</span>
            <span style={{ fontSize: 15, color: "var(--text-3)" }}>Sem problema. Bora pra próxima!</span>
          </div>
        ) : (
          <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: q.options.length > 2 ? "1fr 1fr" : "1fr", gap: 12, minHeight: 320 }}>
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                className="tile"
                onClick={() => answer(i)}
                aria-label={`${"ABCD"[i]}: ${o}`}
                style={{ border: 0, borderRadius: 22, background: ANS[i], color: "var(--on-lime)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: 8 }}
              >
                <Letter i={i} size={52} font={28} />
                <span style={{ ...big, fontSize: o.length > 14 ? 18 : 26, lineHeight: 1.1, overflowWrap: "anywhere" }}>{o}</span>
              </button>
            ))}
          </div>
        )}
      </main>
    );
  }

  if ((game.status === "result" || game.status === "leaderboard") && q) {
    const a = game.myAnswer;
    const right = !!a?.correct;
    const bg = right ? "var(--lime)" : "var(--root-orange)";
    const correctIdx = q.correct ?? [];
    return (
      <main className="stack" style={{ minHeight: "var(--tela)", padding: "20px 20px 28px", background: bg, color: "var(--on-lime)", transition: "background 0.4s" }} role="status">
        {header}
        <div className="grow stack" style={{ alignItems: "center", justifyContent: "center", textAlign: "center", gap: 18 }}>
          <span className="boom" style={{ width: 120, height: 120, borderRadius: 60, background: "var(--on-lime)", color: right ? "var(--lime)" : "var(--root-orange)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {right ? <Check size={64} strokeWidth={3} aria-hidden="true" /> : <X size={60} strokeWidth={3} aria-hidden="true" />}
          </span>
          <span style={{ ...big, fontSize: 46, letterSpacing: -1.5, lineHeight: 1 }}>{right ? "CERTA!" : a ? "NÃO FOI" : "TEMPO ESGOTADO"}</span>
          <span className="boom-late" style={{ ...big, fontSize: 30, padding: "10px 22px", borderRadius: 22, background: "var(--on-lime)", color: right ? "var(--lime)" : "var(--root-orange)" }}>+ {fmt(a?.points ?? 0)}</span>
          {right && (a?.streakAfter ?? 0) > 1 && <span style={{ fontSize: 16, fontWeight: 700 }}>{a!.streakAfter} acertos seguidos. Tá on fire!</span>}
          {!right && correctIdx.length > 0 && (
            <span style={{ fontSize: 16, fontWeight: 700 }}>
              A certa era <b>{correctIdx.map((i) => `${"ABCD"[i]} · ${q.options[i]}`).join(" ou ")}</b>. Na próxima vai!
            </span>
          )}
          {me && <span style={{ fontSize: 15, fontWeight: 600, padding: "10px 18px", borderRadius: 18, border: "2px solid var(--on-lime)" }}>Você está em {me.position}º lugar</span>}
        </div>
      </main>
    );
  }

  // Fim de jogo
  const pos = me?.position ?? 0;
  const medal = pos === 1 ? "OURO" : pos === 2 ? "PRATA" : pos === 3 ? "BRONZE" : "BOA";
  return (
    <main className="stack" style={{ minHeight: "var(--tela)", padding: "20px 20px 28px", gap: 18 }}>
      {header}
      {me ? (
        <>
          <div className="stack" style={{ alignItems: "center", gap: 10, marginTop: 18, textAlign: "center" }}>
            <span className="medal" style={{ width: 132, height: 132, borderRadius: 66, background: "var(--text)", border: `6px solid ${pos <= 3 ? "var(--lime)" : "var(--line)"}`, color: "var(--on-lime)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ ...big, fontSize: 54, lineHeight: 1 }}>{pos}º</span>
              <span style={{ fontSize: 12, fontWeight: 800 }}>de {game.players.length}</span>
            </span>
            <h1 style={{ ...big, margin: "6px 0 0", fontSize: 32, letterSpacing: -1 }}>{medal}, {me.nickname.toUpperCase()}!</h1>
            <span style={{ fontSize: 16, color: "var(--text-3)" }}>{pos <= 3 ? "Você está no pódio do telão" : "Valeu por jogar!"}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            <Stat v={fmt(me.score)} l="pontos" c="var(--lime)" />
            <Stat v={`${me.correct}/${game.total}`} l="acertos" />
            <Stat v={String(me.bestStreak)} l="seguidas" c="var(--root-orange)" />
          </div>
          {pos <= 3 && me.score > 0 && (
            <div className="card outline row" style={{ gap: 12 }}>
              <span style={{ width: 44, height: 44, borderRadius: 14, background: "#B49CF0", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", ...big, fontSize: 13 }}>TOP</span>
              <span className="grow" style={{ fontSize: 14, lineHeight: 1.4 }}>Conquista nova no seu perfil: <b>Pódio do Base Root</b></span>
            </div>
          )}
        </>
      ) : (
        <p className="muted">Fim de jogo! Você assistiu dessa vez.</p>
      )}
      <div className="grow" />
      <Link to="/licao" className="cta" style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Revisar a lição da semana</Link>
      <button type="button" className="pill outline" onClick={() => navigate("/")}>Voltar pro feed</button>
    </main>
  );
}

function Stat({ v, l, c }: { v: string; l: string; c?: string }) {
  return (
    <div className="card sm" style={{ textAlign: "center", padding: "14px 8px" }}>
      <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 24, color: c }}>{v}</div>
      <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{l}</div>
    </div>
  );
}
