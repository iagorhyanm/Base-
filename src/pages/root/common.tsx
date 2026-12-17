import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { onRootChange, rootCall, serverNow } from "../../data/store";
import { Logo } from "../../components/Logo";

export const ANS = ["#C6F432", "#FF7A59", "#5BC0EB", "#B69CFF"];
export const LETTERS = ["A", "B", "C", "D"];
export const POINTS_LABEL: Record<string, string> = { normal: "1000", dobro: "2000", sem: "0" };

export interface RootQuestion {
  id: string;
  type: "quiz" | "vf";
  text: string;
  options: string[];
  correct: number[];
  timeLimit: number;
  pointsMode: "normal" | "dobro" | "sem";
  image: string | null;
}

export interface RootPlayer {
  device: string;
  nickname: string;
  score: number;
  streak: number;
  bestStreak: number;
  correct: number;
  joined: number;
}

export interface RootGame {
  id: string;
  title: string;
  code: string;
  status: "lobby" | "question" | "result" | "leaderboard" | "podium" | "ended";
  index: number;
  total: number;
  questionStartedAt: number | null;
  players: RootPlayer[];
  serverNow: number;
  /** Fundo do quiz (imagem ou GIF), no lobby, nas perguntas e no resultado. */
  background?: string | null;
  question?: { text: string; type: string; options: string[]; image: string | null; timeLimit: number; pointsMode: string; correct?: number[] };
  answered?: number;
  counts?: number[];
  rightCount?: number;
  fastest?: { nickname: string; ms: number } | null;
  myAnswer?: { choice: number; correct?: boolean; points?: number; streakAfter?: number };
  me?: (RootPlayer & { position: number }) | null;
}

/** Acompanha um jogo: busca na hora, a cada aviso de mudança e quando o tempo da pergunta acaba. */
export function useRootGame(id: string | undefined) {
  const [game, setGame] = useState<RootGame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const again = useRef(false);

  const load = useCallback(async () => {
    if (!id) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      setGame(await rootCall<RootGame>("rootGame", { id }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Jogo não encontrado.");
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(load, 250);
      }
    }
  }, [id]);

  useEffect(() => {
    load();
    const off = onRootChange(load);
    const safety = setInterval(load, 4000); // reserva, caso um aviso se perca
    return () => {
      off();
      clearInterval(safety);
    };
  }, [load]);

  // Quando o relógio da pergunta zera, pergunta ao servidor (ele fecha a pergunta).
  useEffect(() => {
    if (game?.status !== "question" || !game.question || !game.questionStartedAt) return;
    const end = game.questionStartedAt + game.question.timeLimit * 1000 + 700;
    const t = setTimeout(load, Math.max(0, end - serverNow()));
    return () => clearTimeout(t);
  }, [game?.status, game?.index, game?.questionStartedAt, game?.question, load]);

  return { game, error, reload: load, setGame };
}

/** Segundos restantes da pergunta, pelo relógio do servidor (atualiza 5x por segundo). */
export function useCountdown(game: RootGame | null) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    if (game?.status !== "question") return;
    const t = setInterval(() => setNow(serverNow()), 200);
    return () => clearInterval(t);
  }, [game?.status]);
  if (game?.status !== "question" || !game.question || !game.questionStartedAt) return { secs: 0, frac: 0 };
  const ms = Math.max(0, game.questionStartedAt + game.question.timeLimit * 1000 - now);
  return { secs: Math.ceil(ms / 1000), frac: ms / (game.question.timeLimit * 1000) };
}

export function Letter({ i, size = 40, font = 20 }: { i: number; size?: number; font?: number }) {
  return (
    <span className="root-letter" aria-hidden="true" style={{ width: size, height: size, color: ANS[i], fontSize: font, borderRadius: size * 0.3 }}>
      {LETTERS[i]}
    </span>
  );
}

export function RootLogo({ size = 30 }: { size?: number }) {
  return (
    <span className="row" style={{ display: "inline-flex", gap: size * 0.3, alignItems: "center", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: size, letterSpacing: -size / 30, lineHeight: 1 }}>
      <Logo height={size * 0.78} label="Base" /> <span style={{ color: "var(--violet)" }}>ROOT</span>
    </span>
  );
}

/** Palco 1280x720 que se ajusta à tela (projetor, TV, notebook). */
export function Stage({ children, label }: { children: React.ReactNode; label: string }) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1280, window.innerHeight / 720));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div className="stage-wrap">
      <main className="stage" aria-label={label} style={{ transform: `scale(${scale})` }}>
        {children}
      </main>
    </div>
  );
}

export const fmt = (n: number) => n.toLocaleString("pt-BR");
export const ini = (name: string) => name.trim().slice(0, 2).toUpperCase();
export const avatarColor = (i: number) => ["#C6F432", "#FF7A59", "#5BC0EB", "#B69CFF", "#F5F0E6", "#FFD23F"][i % 6];
