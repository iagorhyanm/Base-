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
    <header className="row" style={{ justifyContent: "space-between", gap: 8 }}>
      <span style={{ fontWeight: 900, fontSize: 20, letterSpacing: -0.6, whiteSpace: "nowrap" }}>BASE <span style={{ color: "var(--violet)" }}>ROOT</span></span>
      <span className="row" style={{ gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 800, padding: "7px 12px", borderRadius: 14, background: "var(--surface)", border: "1px solid var(--border)", whiteSpace: "nowrap" }}>
          {game.status === "lobby" ? "Sala" : game.status === "podium" || game.status === "ended" ? "Fim" : `${game.index + 1} de ${game.total}`}
        </span>
        {me && <span style={{ fontSize: 12, fontWeight: 800, padding: "7px 12px", borderRadius: 14, background: "var(--lime)", color: "var(--on-lime)", whiteSpace: "nowrap" }}>{fmt(me.score)} pts</span>}
      </span>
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
        <div className="row" style={{ gap: 12, padding: 14, borderRadius: 24, background: "var(--cream)", color: "var(--on-color)" }}>
          <span
            role="timer"
            aria-label={`${secs} segundos`}
            style={{ width: 56, height: 56, borderRadius: 28, flexShrink: 0, background: `conic-gradient(${late ? "var(--coral)" : "#07110B"} 0 ${frac * 100}%, rgba(7,17,11,.12) 0)`, display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.2s linear" }}
          >
            <span style={{ width: 42, height: 42, borderRadius: 21, background: "var(--cream)", display: "flex", alignItems: "center", justifyContent: "center", ...big, fontSize: 20 }}>{secs}</span>
          </span>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.25 }}>{q.text}</h1>
        </div>
        {mine !== undefined ? (
          <div className="grow stack" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }} role="status">
            <span className="pop" style={{ width: 120, height: 120, borderRadius: 36, background: ANS[mine], color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", ...big, fontSize: 56 }}>{"ABCD"[mine]}</span>
            <span style={{ ...big, fontSize: 26 }}>RESPOSTA ENVIADA</span>
            <span style={{ fontSize: 15, color: "var(--text-3)", maxWidth: 260, lineHeight: 1.4 }}>Olha o telão! O resultado aparece quando o tempo acabar.</span>
          </div>
        ) : secs === 0 ? (
          <div className="grow stack" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }} role="status">
            <span style={{ ...big, fontSize: 30, color: "var(--root-orange)" }}>TEMPO ESGOTADO</span>
            <span style={{ fontSize: 15, color: "var(--text-3)" }}>Sem problema. Bora pra próxima!</span>
          </div>
        ) : (
          <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridTemplateRows: q.options.length > 2 ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)", gap: 10, minHeight: 320 }}>
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                className="tile"
                onClick={() => answer(i)}
                aria-label={`${"ABCD"[i]}: ${o}`}
                style={{ position: "relative", overflow: "hidden", border: 0, borderRadius: 28, background: ANS[i], color: "var(--on-lime)", display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "space-between", gap: 10, padding: 14, textAlign: "left", minWidth: 0 }}
              >
                <svg aria-hidden="true" width="120" height="120" viewBox="0 0 100 100" style={{ position: "absolute", right: -30, bottom: -30, opacity: 0.14 }}>
                  {i % 2 === 0 ? <circle cx="50" cy="50" r="50" fill="#07110B" /> : <rect width="100" height="100" rx="26" fill="#07110B" />}
                </svg>
                <Letter i={i} size={44} font={22} />
                <span style={{ position: "relative", ...big, fontSize: o.length > 14 ? 20 : 34, lineHeight: 1, letterSpacing: -1, overflowWrap: "anywhere" }}>{o}</span>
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
      <main className="stack" style={{ minHeight: "var(--tela)", padding: "18px 16px 24px", gap: 12 }} role="status">
        {header}
        <div className="grow blk" style={{ background: bg, borderRadius: 36, alignItems: "center", justifyContent: "center", textAlign: "center", gap: 18, padding: "28px 20px" }}>
          <svg className="blk-shape" aria-hidden="true" width="220" height="220" viewBox="0 0 100 100" style={{ right: -70, top: -60 }}>
            <circle cx="50" cy="50" r="40" fill="none" stroke="#07110B" strokeWidth="14" />
          </svg>
          <span className="boom" style={{ width: 112, height: 112, borderRadius: 34, background: "var(--on-lime)", color: right ? "var(--lime)" : "var(--root-orange)", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
            {right ? <Check size={64} strokeWidth={3} aria-hidden="true" /> : <X size={60} strokeWidth={3} aria-hidden="true" />}
          </span>
          <span style={{ ...big, fontSize: 52, letterSpacing: -2, lineHeight: 0.95, position: "relative" }}>{right ? "CERTA!" : a ? "NÃO FOI" : "TEMPO ESGOTADO"}</span>
          <span className="boom-late" style={{ ...big, fontSize: 30, padding: "10px 22px", borderRadius: 22, background: "var(--on-lime)", color: right ? "var(--lime)" : "var(--root-orange)" }}>+ {fmt(a?.points ?? 0)}</span>
          {right && (a?.streakAfter ?? 0) > 1 && <span style={{ fontSize: 16, fontWeight: 700 }}>{a!.streakAfter} acertos seguidos. Tá on fire!</span>}
          {!right && correctIdx.length > 0 && (
            <span style={{ fontSize: 16, fontWeight: 700 }}>
              A certa era <b>{correctIdx.map((i) => `${"ABCD"[i]} · ${q.options[i]}`).join(" ou ")}</b>. Na próxima vai!
            </span>
          )}
        </div>
        {me && (
          <div className="grid2" style={{ gap: 8 }}>
            <div className="card sm"><div className="small muted" style={{ fontWeight: 600 }}>Posição</div><div style={{ ...big, fontSize: 26 }}>{me.position}º</div></div>
            <div className="card sm"><div className="small muted" style={{ fontWeight: 600 }}>Sequência</div><div style={{ ...big, fontSize: 26, color: "var(--coral)" }}>{me.streak}</div></div>
          </div>
        )}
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
          <div className="blk cream" style={{ alignItems: "center", gap: 10, textAlign: "center", borderRadius: 36, padding: "24px 18px" }}>
            <svg className="blk-shape" aria-hidden="true" width="200" height="200" viewBox="0 0 100 100" style={{ left: -70, bottom: -80, opacity: 0.1 }}>
              <circle cx="50" cy="50" r="40" fill="none" stroke="#07110B" strokeWidth="14" />
            </svg>
            <span className="medal" style={{ width: 128, height: 128, borderRadius: 40, background: pos <= 3 ? "var(--lime)" : "var(--surface-2)", border: "6px solid #07110B", color: pos <= 3 ? "var(--on-lime)" : "var(--text)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", position: "relative" }}>
              <span style={{ ...big, fontSize: 54, lineHeight: 1 }}>{pos}º</span>
              <span style={{ fontSize: 12, fontWeight: 800 }}>de {game.players.length}</span>
            </span>
            <h1 style={{ ...big, margin: "6px 0 0", fontSize: 32, letterSpacing: -1, position: "relative" }}>{medal}, {me.nickname.toUpperCase()}!</h1>
            <span style={{ fontSize: 16, fontWeight: 600, position: "relative" }}>{pos <= 3 ? "Você está no pódio do telão" : "Valeu por jogar!"}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            <Stat v={fmt(me.score)} l="pontos" bg="var(--lime)" />
            <Stat v={`${me.correct}/${game.total}`} l="acertos" bg="var(--sky)" />
            <Stat v={String(me.bestStreak)} l="seguidas" bg="var(--coral)" />
          </div>
          {pos <= 3 && me.score > 0 && (
            <div className="card row" style={{ gap: 12 }}>
              <span style={{ width: 44, height: 44, borderRadius: 14, background: "var(--violet)", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", ...big, fontSize: 13, flexShrink: 0 }}>TOP</span>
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

function Stat({ v, l, bg }: { v: string; l: string; bg: string }) {
  return (
    <div style={{ textAlign: "center", padding: "14px 8px", borderRadius: 22, background: bg, color: "var(--on-color)" }}>
      <div style={{ fontWeight: 900, fontSize: 24, lineHeight: 1 }}>{v}</div>
      <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>{l}</div>
    </div>
  );
}
