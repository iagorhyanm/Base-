import { fileUrl } from "../../data/api";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check } from "lucide-react";
import { rootCall, useCan } from "../../data/store";
import { toast } from "../../components/Toast";
import { ANS, avatarColor, fmt, Letter, POINTS_LABEL, RootLogo, Stage, useCountdown, useRootGame, type RootGame } from "./common";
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
  const bg = game.background && ["lobby", "question", "result"].includes(game.status) ? fileUrl(game.background) : null;
  return (
    <>
      {bg && (
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, zIndex: -1, backgroundImage: `url("${bg}")`, backgroundSize: "cover", backgroundPosition: "center" }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.4)" }} />
        </div>
      )}
      {game.status === "lobby" && <Lobby game={game} action={b("COMEÇAR O JOGO")} />}
      {game.status === "question" && <Pergunta game={game} action={coord ? b("Fechar pergunta") : null} />}
      {game.status === "result" && <Resultado game={game} action={b("Ver placar")} />}
      {game.status === "leaderboard" && <Placar game={game} action={b(game.index >= game.total - 1 ? "Ver pódio" : "Próxima pergunta")} />}
      {game.status === "podium" && <Podio game={game} action={b("Encerrar")} />}
    </>
  );
}

function Header({ right, label }: { game?: RootGame; right: React.ReactNode; label?: React.ReactNode }) {
  return (
    <header className="row" style={{ justifyContent: "space-between", gap: 16, flexShrink: 0 }}>
      <span className="row" style={{ gap: 14, minWidth: 0 }}>
        <span style={{ ...big, fontSize: 26, letterSpacing: -0.8, whiteSpace: "nowrap" }}>BASE <span style={{ color: "var(--violet)" }}>ROOT</span></span>
        {label}
      </span>
      <span className="row" style={{ gap: 10, flexShrink: 0 }}>{right}</span>
    </header>
  );
}

const chip = { fontSize: 16, fontWeight: 800, padding: "9px 16px", borderRadius: 18, background: "var(--surface)", border: "1px solid var(--border)", whiteSpace: "nowrap" } as const;

function Lobby({ game, action }: { game: RootGame; action: React.ReactNode }) {
  const joinUrl = `${location.host}/root/entrar`;
  return (
    <div style={{ height: "100%", padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.45fr) minmax(0, 1fr)", gap: 16, height: 340, flexShrink: 0 }}>
        <div className="blk violet" style={{ borderRadius: 36, padding: "28px 34px" }}>
          <svg className="blk-shape" aria-hidden="true" width="360" height="360" viewBox="0 0 100 100" style={{ right: -90, top: -110, opacity: 0.16 }}>
            <rect x="8" y="8" width="84" height="84" rx="26" fill="none" stroke="#07110B" strokeWidth="12" />
          </svg>
          <div className="row" style={{ gap: 10, fontSize: 15, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", position: "relative" }}>
            <span className="live-dot" aria-hidden="true" /> Ao vivo na Base · Escola Sabatina
          </div>
          <h1 style={{ ...big, margin: "10px 0 0", fontSize: 118, lineHeight: 0.82, letterSpacing: -5, position: "relative" }}>BASE<br />ROOT</h1>
          <span style={{ flex: 1 }} />
          <div style={{ fontSize: 26, fontWeight: 700, position: "relative" }}>{game.title} · {game.total} {game.total === 1 ? "pergunta" : "perguntas"}</div>
        </div>
        <div className="blk cream" style={{ borderRadius: 36, padding: "26px 28px" }}>
          <div style={{ fontSize: 14, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, color: "var(--green-ink)" }}>Como entrar</div>
          <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15, marginTop: 10, letterSpacing: -0.5 }}>Abra o app da Base. O convite já apareceu no seu celular.</div>
          <span style={{ flex: 1 }} />
          <div className="row" style={{ gap: 12, padding: "12px 12px 12px 16px", borderRadius: 22, background: "rgba(7,17,11,.08)", justifyContent: "space-between" }}>
            <span style={{ fontSize: 15, fontWeight: 700, minWidth: 0 }}>Sem o app? {joinUrl}</span>
            <span style={{ ...big, fontSize: 44, letterSpacing: 5, padding: "4px 16px", borderRadius: 16, background: "#07110B", color: "var(--lime)", flexShrink: 0 }} aria-label={`Código ${game.code.split("").join(" ")}`}>{game.code}</span>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, borderRadius: 36, background: "var(--surface)", border: "1px solid var(--border)", padding: "22px 26px", display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="row" style={{ gap: 14, justifyContent: "space-between" }}>
          <div className="row" style={{ alignItems: "baseline", gap: 12, minWidth: 0 }}>
            <span style={{ ...big, fontSize: 60, color: "var(--lime)", lineHeight: 1, letterSpacing: -2 }}>{game.players.length}</span>
            <span style={{ fontSize: 22, fontWeight: 800 }}>{game.players.length === 1 ? "jogador" : "jogadores"} na sala</span>
            <span style={{ fontSize: 20, color: "var(--muted)" }}>· quem não quiser jogar só assiste</span>
          </div>
          {action}
        </div>
        <div style={{ flex: 1, display: "flex", flexWrap: "wrap", alignContent: "flex-start", gap: 10, minHeight: 0, overflow: "hidden" }} aria-live="polite">
          {[...game.players].sort((a, b) => a.joined - b.joined).map((p, i) => (
            <span key={p.device} className="pop" style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 16px 6px 6px", borderRadius: 24, background: "var(--surface-2)", fontSize: 19, fontWeight: 700 }}>
              <PersonAvatar id={p.device} name={p.nickname} color={avatarColor(i)} size={36} fontSize={13} />
              {p.nickname}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Pergunta({ game, action }: { game: RootGame; action: React.ReactNode }) {
  const { secs, frac } = useCountdown(game);
  const q = game.question!;
  const late = secs <= 5;
  return (
    <div style={{ height: "100%", padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
      <Header
        game={game}
        right={
          <>
            <span style={chip}>Pergunta {game.index + 1} de {game.total}</span>
            <span style={chip} aria-live="polite"><span style={{ color: "var(--lime)" }}>{game.answered ?? 0} de {game.players.length}</span> responderam</span>
            {action}
          </>
        }
      />
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) 260px", gap: 14 }}>
        <div className="blk cream" style={{ borderRadius: 36, padding: "30px 36px", justifyContent: "center", gap: 18 }}>
          <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: "var(--green-ink)" }}>{game.title}</div>
          <div className="row" style={{ gap: 24, alignItems: "center" }}>
            <h1 style={{ ...big, margin: 0, fontSize: q.text.length > 70 ? 40 : 52, lineHeight: 1.02, letterSpacing: -1.5, flex: 1, minWidth: 0 }}>{q.text}</h1>
            {q.image ? <img src={q.image} alt="" style={{ maxWidth: 300, maxHeight: 200, borderRadius: 22, objectFit: "contain" }} /> : null}
          </div>
        </div>
        <div className="blk" style={{ borderRadius: 36, background: late ? "var(--coral)" : "var(--lime)", alignItems: "center", justifyContent: "center", gap: 12, transition: "background-color var(--d3) var(--e-out)" }}>
          <div
            role="timer"
            aria-label={`${secs} segundos`}
            style={{ width: 170, height: 170, borderRadius: 85, background: `conic-gradient(#07110B ${Math.round(frac * 360)}deg, rgba(7,17,11,.15) 0)`, display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <div style={{ width: 138, height: 138, borderRadius: 69, background: late ? "var(--coral)" : "var(--lime)", display: "flex", alignItems: "center", justifyContent: "center", transition: "background-color var(--d3) var(--e-out)" }}>
              <span style={{ ...big, fontSize: 72, lineHeight: 1, letterSpacing: -2 }}>{secs}</span>
            </div>
          </div>
          <span style={{ fontSize: 15, fontWeight: 700 }}>segundos · até {POINTS_LABEL[q.pointsMode] ?? "1000"} pts</span>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, flexShrink: 0 }}>
        {q.options.map((o, i) => (
          <div key={i} style={{ position: "relative", overflow: "hidden", height: 100, borderRadius: 28, background: ANS[i], color: "var(--on-lime)", display: "flex", alignItems: "center", gap: 20, padding: "0 24px" }}>
            <svg aria-hidden="true" width="150" height="150" viewBox="0 0 100 100" style={{ position: "absolute", right: -40, top: -25, opacity: 0.14 }}>
              {i % 2 === 0 ? <circle cx="50" cy="50" r="50" fill="#07110B" /> : <rect width="100" height="100" rx="26" fill="#07110B" />}
            </svg>
            <Letter i={i} size={56} font={30} />
            <span style={{ ...big, fontSize: o.length > 28 ? 28 : 38, letterSpacing: -1, position: "relative", minWidth: 0, overflowWrap: "anywhere" }}>{o}</span>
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
    <div style={{ height: "100%", padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
      <Header game={game} label={<span style={{ fontSize: 20, fontWeight: 700, color: "var(--text-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{q.text}</span>} right={action} />
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: `repeat(${q.options.length}, minmax(0, 1fr))`, gap: 12 }}>
        {q.options.map((o, i) => {
          const right = q.correct?.includes(i);
          return (
            <div key={i} style={{ borderRadius: 28, background: "var(--surface)", border: "1px solid var(--border)", padding: 12, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 10, minWidth: 0 }}>
              <span style={{ ...big, fontSize: 44, textAlign: "center", color: right ? "var(--text)" : "var(--muted)" }}>{counts[i] ?? 0}</span>
              <div className="grow-bar" style={{ width: "100%", height: Math.max(14, Math.round(((counts[i] ?? 0) / max) * 300)), borderRadius: 20, background: ANS[i], opacity: right ? 1 : 0.4, animationDelay: `${i * 80}ms` }} />
              <div style={{ minHeight: 64, borderRadius: 20, background: ANS[i], opacity: right ? 1 : 0.4, color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "6px 10px" }}>
                <Letter i={i} size={34} font={17} />
                <span style={{ ...big, fontSize: o.length > 14 ? 18 : 26, lineHeight: 1.1, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{o}</span>
                {right && <Check size={28} strokeWidth={3} role="img" aria-label="Resposta certa" style={{ flexShrink: 0 }} />}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, flexShrink: 0 }}>
        <div className="row" style={{ gap: 14, height: 72, padding: "0 24px", borderRadius: 24, background: "var(--lime)", color: "var(--on-lime)" }}>
          <span style={{ ...big, fontSize: 36, letterSpacing: -1 }}>{game.rightCount ?? 0}/{game.players.length}</span>
          <span style={{ fontSize: 20, fontWeight: 700 }}>acertaram</span>
        </div>
        <div className="row" style={{ gap: 14, height: 72, padding: "0 24px", borderRadius: 24, background: "var(--cream)", color: "var(--on-color)" }}>
          {game.fastest ? (
            <>
              <span style={{ ...big, fontSize: 36, letterSpacing: -1 }}>{(game.fastest.ms / 1000).toFixed(1).replace(".", ",")} s</span>
              <span style={{ fontSize: 20, fontWeight: 700 }}>{game.fastest.nickname} foi quem acertou mais rápido</span>
            </>
          ) : (
            <span style={{ fontSize: 20, fontWeight: 700 }}>Ninguém acertou essa. Bora pra próxima!</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Placar({ game, action }: { game: RootGame; action: React.ReactNode }) {
  return (
    <div style={{ height: "100%", padding: 24, display: "grid", gridTemplateColumns: "330px minmax(0, 1fr)", gap: 14 }}>
      <div className="blk sun" style={{ borderRadius: 36, padding: 28 }}>
        <svg className="blk-shape" aria-hidden="true" width="300" height="300" viewBox="0 0 100 100" style={{ left: -90, bottom: -60, opacity: 0.14 }}>
          <circle cx="50" cy="50" r="40" fill="none" stroke="#07110B" strokeWidth="14" />
        </svg>
        <span style={{ ...big, fontSize: 24, letterSpacing: -0.6, position: "relative" }}>BASE ROOT</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 17, fontWeight: 700, position: "relative" }}>Depois da pergunta {game.index + 1} de {game.total}</span>
        <h1 style={{ ...big, margin: "6px 0 22px", fontSize: 96, lineHeight: 0.82, letterSpacing: -4, position: "relative" }}>PLA<br />CAR</h1>
        {action && <div className="on-color" style={{ position: "relative" }}>{action}</div>}
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 12, minWidth: 0 }}>
        {game.players.slice(0, 5).map((p, i) => (
          <li key={p.device} className="slide-in" style={{ height: 92, borderRadius: 28, background: i === 0 ? "var(--lime)" : "var(--surface)", border: `1px solid ${i === 0 ? "var(--lime)" : "var(--border)"}`, color: i === 0 ? "var(--on-lime)" : "var(--text)", display: "flex", alignItems: "center", gap: 20, padding: "0 28px", animationDelay: `${i * 80}ms` }}>
            <span style={{ ...big, width: 40, fontSize: 34 }}>{i + 1}</span>
            <PersonAvatar id={p.device} name={p.nickname} color={avatarColor(i)} size={52} fontSize={18} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 28, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.nickname}</span>
            {p.streak > 1 && <span style={{ fontSize: 15, fontWeight: 800, padding: "6px 12px", borderRadius: 12, background: "#07110B", color: "var(--coral)", whiteSpace: "nowrap" }}>{p.streak} seguidas</span>}
            <span style={{ ...big, fontSize: 34, letterSpacing: -1 }}>{fmt(p.score)}</span>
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
    { p: top[1], pos: 2, h: 250, bg: "var(--cream)", ring: "var(--cream)", delay: "0.3s", who: "1.0s" },
    { p: top[0], pos: 1, h: 330, bg: "var(--lime)", ring: "var(--lime)", delay: "0.6s", who: "1.4s" },
    { p: top[2], pos: 3, h: 190, bg: "var(--coral)", ring: "var(--coral)", delay: "0s", who: "0.7s" },
  ];
  return (
    <div style={{ position: "relative", height: "100%", padding: "24px 24px 0", display: "flex", flexDirection: "column" }}>
      <div aria-hidden="true" className="sparks" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        {CONFETE.map((c, i) => <span key={i} className="confetti" style={{ left: c.x, background: c.c, animationDelay: c.d, animationDuration: c.dur }} />)}
      </div>
      <div style={{ position: "relative" }}>
        <Header game={game} label={<span style={{ fontSize: 18, fontWeight: 700, color: "var(--text-soft)" }}>Fim de jogo · {game.players.length} jogadores</span>} right={action} />
      </div>
      <h1 style={{ ...big, margin: "6px 0 0", textAlign: "center", fontSize: 76, letterSpacing: -3, position: "relative" }}>PÓDIO</h1>
      <ol style={{ flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 18, position: "relative", listStyle: "none", margin: 0, padding: 0 }}>
        {order.map(({ p, pos, h, bg, ring, delay, who }, i) => (
          <li key={pos} style={{ width: 280, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, visibility: p ? "visible" : "hidden" }} aria-label={p ? `${pos}º lugar: ${p.nickname}, ${p.score} pontos` : undefined}>
            <div className="drop-in" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, animationDelay: who }}>
              <span className={pos === 1 ? "medal" : undefined} style={{ borderRadius: "36%", border: `4px solid ${ring}`, display: "inline-flex", animationDelay: who }}>
                {p ? <PersonAvatar id={p.device} name={p.nickname} color={avatarColor(i + 1)} size={84} fontSize={28} /> : <span style={{ width: 84, height: 84 }} />}
              </span>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{p?.nickname}</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: "var(--text-3)" }}>{p ? fmt(p.score) : 0} pts</span>
            </div>
            <div className="rise" style={{ width: "100%", height: h, borderRadius: "36px 36px 0 0", background: bg, color: "var(--on-lime)", display: "flex", justifyContent: "center", paddingTop: 18, animationDelay: delay }}>
              <span style={{ ...big, fontSize: 84, lineHeight: 1 }}>{pos}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
