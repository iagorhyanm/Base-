import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check } from "lucide-react";
import { rootCall, useCan } from "../../data/store";
import { toast } from "../../components/Toast";
import { ANS, avatarColor, fmt, Letter, POINTS_LABEL, RootLogo, Stage, useCountdown, useRootGame, type RootGame } from "./common";
import { Logo } from "../../components/Logo";
import { PersonAvatar } from "../../components/Avatar";

const big = { fontFamily: "var(--font-title)", fontWeight: 900 } as const;

export default function RootTelao() {
  const { gameId } = useParams();
  const { game, error, setGame } = useRootGame(gameId);
  const coord = useCan("root");
  const [busy, setBusy] = useState(false);

  const advance = async () => {
    if (!coord) return toast("Entre com uma conta que tenha acesso ao Base Root para comandar o jogo.");
    if (busy || !game || game.status === "ended") return;
    setBusy(true);
    try {
      setGame(await rootCall<RootGame>("rootAdvance", { gameId: game.id }));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não deu para avançar.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === " " || e.key === "ArrowRight") && !(e.target as HTMLElement).closest("input, textarea, button")) {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (error && !game) return <Stage label="Base Root"><div style={{ padding: 60, fontSize: 28 }}>{error} <Link to="/root">Voltar</Link></div></Stage>;
  if (!game) return <Stage label="Base Root"><div style={{ padding: 60 }}><RootLogo size={60} /></div></Stage>;

  const btn = (label: string) => (
    <button type="button" className="pill lime" style={{ minHeight: 52, padding: "0 28px", fontSize: 18 }} onClick={advance} disabled={busy} aria-keyshortcuts="Space ArrowRight">
      {label}
    </button>
  );

  return (
    <>
      <Stage label="Telão do Base Root">
        <RootScreens game={game} btn={btn} coord={coord} />
        {game.status === "ended" && (
          <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 24 }}>
            <RootLogo size={80} />
            <div style={{ fontSize: 28, fontWeight: 700 }}>Jogo encerrado. Valeu, galera!</div>
            <Link to="/root" className="pill outline" style={{ fontSize: 18 }}>Voltar aos quizzes</Link>
          </div>
        )}
        {!coord && game.status !== "ended" && (
          <span className="small muted" style={{ position: "absolute", left: 40, bottom: 16 }}>
            Para comandar, entre com uma conta que tenha acesso ao Base Root.
          </span>
        )}
      </Stage>
    </>
  );
}

/**
 * As telas do jogo (lobby, pergunta, resultado, placar, pódio).
 * Sem `btn`, ficam sem botões: é o telão comandado pelo controle remoto.
 */
export function RootScreens({ game, btn, coord = false }: { game: RootGame; btn?: (label: string) => React.ReactNode; coord?: boolean }) {
  const b = (label: string) => (btn ? btn(label) : null);
  return (
    <>
      {game.status === "lobby" && <Lobby game={game} action={b("COMEÇAR O JOGO")} />}
      {game.status === "question" && <Pergunta game={game} action={coord ? b("Fechar pergunta") : null} />}
      {game.status === "result" && <Resultado game={game} action={b("Ver placar")} />}
      {game.status === "leaderboard" && <Placar game={game} action={b(game.index >= game.total - 1 ? "Ver pódio" : "Próxima pergunta")} />}
      {game.status === "podium" && <Podio game={game} action={b("Encerrar")} />}
    </>
  );
}

function Header({ game, right }: { game: RootGame; right: React.ReactNode }) {
  return (
    <header className="row" style={{ justifyContent: "space-between" }}>
      <span style={{ fontSize: 18, fontWeight: 700, color: "var(--text-3)", minWidth: 260 }}>
        {game.status === "leaderboard" ? "Depois da pergunta" : "Pergunta"} {game.index + 1} de {game.total}
      </span>
      <RootLogo />
      <span style={{ minWidth: 260, display: "flex", justifyContent: "flex-end" }}>{right}</span>
    </header>
  );
}

function Lobby({ game, action }: { game: RootGame; action: React.ReactNode }) {
  const joinUrl = `${location.host}/root/entrar`;
  return (
    <div style={{ height: "100%", padding: "36px 48px", display: "flex", flexDirection: "column", gap: 24 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "var(--lime)", letterSpacing: 1, textTransform: "uppercase" }}>Ao vivo na Base · Escola Sabatina</div>
          <h1 style={{ ...big, margin: "8px 0 0", fontSize: 96, lineHeight: 0.9, letterSpacing: -3, display: "flex", alignItems: "center", gap: 28 }}><Logo height={72} label="Base" /> <span style={{ color: "var(--lime)" }}>ROOT</span></h1>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 14 }}>{game.title} · {game.total} {game.total === 1 ? "pergunta" : "perguntas"}</div>
        </div>
        <div style={{ width: 320, padding: 22, borderRadius: 24, background: "var(--text)", color: "var(--on-lime)" }}>
          <div style={{ fontSize: 15, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5, color: "var(--mid)" }}>Como entrar</div>
          <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.35, marginTop: 8 }}>Abra o app da Base. O convite já apareceu aí no seu celular.</div>
          <div style={{ fontSize: 15, color: "var(--mid)", marginTop: 10 }}>Sem o app? Entre em <b>{joinUrl}</b></div>
          <div style={{ ...big, fontSize: 56, letterSpacing: 6, marginTop: 4 }} aria-label={`Código ${game.code.split("").join(" ")}`}>{game.code}</div>
        </div>
      </div>
      <div className="row" style={{ alignItems: "baseline", gap: 14 }}>
        <span style={{ ...big, fontSize: 64, color: "var(--lime)", lineHeight: 1 }}>{game.players.length}</span>
        <span style={{ fontSize: 24, fontWeight: 700 }}>{game.players.length === 1 ? "jogador" : "jogadores"} na sala</span>
        <span style={{ fontSize: 18, color: "var(--text-2)" }}>· quem não quiser jogar só assiste</span>
      </div>
      <div style={{ flex: 1, display: "flex", flexWrap: "wrap", alignContent: "flex-start", gap: 12, minHeight: 0, overflow: "hidden" }} aria-live="polite">
        {[...game.players].sort((a, b) => a.joined - b.joined).map((p, i) => (
          <span key={p.device} className="pop" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 18px 8px 8px", borderRadius: 28, background: "var(--surface)", fontSize: 20, fontWeight: 700 }}>
            <PersonAvatar id={p.device} name={p.nickname} color={avatarColor(i)} size={40} fontSize={15} />
            {p.nickname}
          </span>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span style={{ fontSize: 16, color: "var(--text-2)" }}>{action ? "Espaço ou → avança" : ""}</span>
        {action}
      </div>
    </div>
  );
}

function Pergunta({ game, action }: { game: RootGame; action: React.ReactNode }) {
  const { secs, frac } = useCountdown(game);
  const q = game.question!;
  const late = secs <= 5;
  return (
    <div style={{ height: "100%", padding: "28px 40px 36px", display: "flex", flexDirection: "column", gap: 22 }}>
      <Header
        game={game}
        right={
          <span style={{ fontSize: 18, fontWeight: 700, padding: "8px 16px", borderRadius: 20, background: "var(--surface)" }} aria-live="polite">
            <span style={{ color: "var(--lime)" }}>{game.answered ?? 0}</span> de {game.players.length} responderam
          </span>
        }
      />
      <div style={{ padding: "26px 32px", borderRadius: 24, background: "var(--text)", color: "var(--on-lime)", textAlign: "center" }}>
        <h1 style={{ ...big, margin: 0, fontSize: q.text.length > 70 ? 36 : 46, lineHeight: 1.1, letterSpacing: -1 }}>{q.text}</h1>
      </div>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 48, minHeight: 0 }}>
        <div
          role="timer"
          aria-label={`${secs} segundos`}
          style={{ width: 150, height: 150, borderRadius: 75, background: `conic-gradient(${late ? "var(--root-orange)" : "var(--lime)"} ${Math.round(frac * 360)}deg, var(--line) 0)`, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          <div style={{ width: 122, height: 122, borderRadius: 61, background: "var(--bg)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span style={{ ...big, fontSize: 58, lineHeight: 1, color: late ? "var(--root-orange)" : undefined }}>{secs}</span>
            <span style={{ fontSize: 13, color: "var(--text-2)", fontWeight: 600 }}>segundos</span>
          </div>
        </div>
        {q.image ? <img src={q.image} alt="" style={{ maxWidth: 420, maxHeight: 170, borderRadius: 20, objectFit: "contain" }} /> : null}
        <div style={{ width: 150, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          <span style={{ ...big, fontSize: 44, color: "var(--lime)" }}>{POINTS_LABEL[q.pointsMode] ?? "1000"}</span>
          <span style={{ fontSize: 13, color: "var(--text-2)", fontWeight: 600 }}>pontos máx.</span>
          {action && <div style={{ marginTop: 10, transform: "scale(0.8)" }}>{action}</div>}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {q.options.map((o, i) => (
          <div key={i} style={{ height: 96, borderRadius: 20, background: ANS[i], color: "var(--on-lime)", display: "flex", alignItems: "center", gap: 20, padding: "0 24px" }}>
            <Letter i={i} size={56} font={30} />
            <span style={{ ...big, fontWeight: 800, fontSize: o.length > 28 ? 26 : 34 }}>{o}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Resultado({ game, action }: { game: RootGame; action: React.ReactNode }) {
  const q = game.question!;
  const counts = game.counts ?? [];
  const max = Math.max(1, ...counts);
  return (
    <div style={{ height: "100%", padding: "28px 40px 36px", display: "flex", flexDirection: "column", gap: 20 }}>
      <Header game={game} right={action} />
      <div style={{ padding: "20px 32px", borderRadius: 24, background: "var(--text)", color: "var(--on-lime)", textAlign: "center" }}>
        <h1 style={{ ...big, margin: 0, fontSize: 40, lineHeight: 1.1, letterSpacing: -1 }}>{q.text}</h1>
      </div>
      <div style={{ flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 28, minHeight: 0, paddingTop: 10 }}>
        {q.options.map((o, i) => {
          const right = q.correct?.includes(i);
          return (
            <div key={i} style={{ width: q.options.length > 2 ? 240 : 320, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 10, opacity: right ? 1 : 0.5 }}>
              <span style={{ ...big, fontSize: 40 }}>{counts[i] ?? 0}</span>
              <div className="grow-bar" style={{ width: "100%", height: Math.max(12, Math.round(((counts[i] ?? 0) / max) * 220)), borderRadius: "16px 16px 0 0", background: ANS[i], animationDelay: `${i * 0.12}s` }} />
              <div style={{ width: "100%", minHeight: 80, borderRadius: "0 0 16px 16px", background: ANS[i], color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginTop: -10, padding: "8px 10px" }}>
                <Letter i={i} size={36} font={18} />
                <span style={{ ...big, fontSize: o.length > 14 ? 18 : 24, lineHeight: 1.1, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{o}</span>
                {right && <Check size={30} strokeWidth={3} role="img" aria-label="Resposta certa" />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="row" style={{ justifyContent: "center", gap: 16, fontSize: 20, fontWeight: 700 }}>
        <span style={{ padding: "10px 20px", borderRadius: 22, background: "var(--surface)" }}>
          <span style={{ color: "var(--lime)" }}>{game.rightCount ?? 0} de {game.players.length}</span> acertaram
        </span>
        {game.fastest && (
          <span style={{ padding: "10px 20px", borderRadius: 22, background: "var(--surface)" }}>
            Mais rápido: <span style={{ color: "var(--lime)" }}>{game.fastest.nickname} · {(game.fastest.ms / 1000).toFixed(1).replace(".", ",")} s</span>
          </span>
        )}
      </div>
    </div>
  );
}

function Placar({ game, action }: { game: RootGame; action: React.ReactNode }) {
  return (
    <div style={{ height: "100%", padding: "28px 40px 36px", display: "flex", flexDirection: "column", gap: 22 }}>
      <Header game={game} right={action} />
      <h1 style={{ ...big, margin: 0, textAlign: "center", fontSize: 56, letterSpacing: -1.5 }}>PLACAR</h1>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12, width: 860, alignSelf: "center" }}>
        {game.players.slice(0, 5).map((p, i) => (
          <li key={p.device} className="slide-in" style={{ height: 76, borderRadius: 20, background: i === 0 ? "var(--lime)" : "var(--surface)", color: i === 0 ? "var(--on-lime)" : "var(--text)", display: "flex", alignItems: "center", gap: 20, padding: "0 24px", animationDelay: `${i * 0.1}s` }}>
            <span style={{ ...big, width: 40, fontSize: 30 }}>{i + 1}</span>
            <PersonAvatar id={p.device} name={p.nickname} color={avatarColor(i)} size={48} fontSize={17} />
            <span style={{ flex: 1, fontSize: 26, fontWeight: 800 }}>{p.nickname}</span>
            {p.streak > 1 && <span style={{ fontSize: 15, fontWeight: 800, padding: "6px 12px", borderRadius: 14, background: "var(--bg)", color: "var(--root-orange)" }}>{p.streak} seguidas</span>}
            <span style={{ ...big, fontSize: 30 }}>{fmt(p.score)}</span>
          </li>
        ))}
        {!game.players.length && <li style={{ textAlign: "center", fontSize: 22 }} className="muted">Ninguém jogou essa rodada.</li>}
      </ol>
    </div>
  );
}

const CONFETE = Array.from({ length: 22 }, (_, i) => ({ x: `${(i * 53) % 100}%`, c: ANS[i % 4], d: `${((i * 0.37) % 3).toFixed(2)}s`, dur: `${(2.6 + (i % 4) * 0.4).toFixed(1)}s` }));

function Podio({ game, action }: { game: RootGame; action: React.ReactNode }) {
  const top = game.players.slice(0, 3);
  const order = [
    { p: top[1], pos: 2, h: 230, bg: "var(--text)", ring: "var(--text)", delay: "0.3s", who: "1.0s" },
    { p: top[0], pos: 1, h: 310, bg: "var(--lime)", ring: "var(--lime)", delay: "0.6s", who: "1.4s" },
    { p: top[2], pos: 3, h: 170, bg: "var(--sand)", ring: "var(--sand)", delay: "0s", who: "0.7s" },
  ];
  return (
    <div style={{ position: "relative", height: "100%", padding: "28px 40px 0", display: "flex", flexDirection: "column" }}>
      <div aria-hidden="true" className="sparks" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        {CONFETE.map((c, i) => <span key={i} className="confetti" style={{ left: c.x, background: c.c, animationDelay: c.d, animationDuration: c.dur }} />)}
      </div>
      <header className="row" style={{ justifyContent: "space-between", position: "relative" }}>
        <span style={{ fontSize: 18, fontWeight: 700, color: "var(--text-3)", minWidth: 260 }}>Fim de jogo · {game.players.length} jogadores</span>
        <RootLogo />
        <span style={{ minWidth: 260, display: "flex", justifyContent: "flex-end" }}>{action}</span>
      </header>
      <h1 style={{ ...big, margin: "16px 0 0", textAlign: "center", fontSize: 60, letterSpacing: -2, position: "relative" }}>PÓDIO</h1>
      <ol style={{ flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 18, position: "relative", listStyle: "none", margin: 0, padding: 0 }}>
        {order.map(({ p, pos, h, bg, ring, delay, who }, i) => (
          <li key={pos} style={{ width: 280, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, visibility: p ? "visible" : "hidden" }} aria-label={p ? `${pos}º lugar: ${p.nickname}, ${p.score} pontos` : undefined}>
            <div className="drop-in" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, animationDelay: who }}>
              <span style={{ borderRadius: "50%", border: `4px solid ${ring}`, display: "inline-flex" }}>
                {p ? <PersonAvatar id={p.device} name={p.nickname} color={avatarColor(i + 1)} size={84} fontSize={28} /> : <span style={{ width: 84, height: 84 }} />}
              </span>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{p?.nickname}</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: "var(--text-3)" }}>{p ? fmt(p.score) : 0} pts</span>
            </div>
            <div className="rise" style={{ width: "100%", height: h, borderRadius: "20px 20px 0 0", background: bg, color: "var(--on-lime)", display: "flex", justifyContent: "center", paddingTop: 18, animationDelay: delay }}>
              <span style={{ ...big, fontSize: 72, lineHeight: 1 }}>{pos}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
