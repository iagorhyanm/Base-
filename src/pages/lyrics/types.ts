/** Tipos do Base Lyrics (protocolo em shared/lyrics.js). Usados no app e no programa do notebook. */

export type LiveKind = "lyrics" | "slides" | "aviso" | "root" | "envelope" | "enquete" | "checkin";
export type ScreenMode = "text" | "black" | "logo" | "clear";
export type RootPhase = "lobby" | "pergunta" | "resultado" | "placar" | "podio";

export interface LiveState {
  rev: number;
  kind: LiveKind;
  songId: string | null;
  index: number;
  deckId: string | null;
  slide: number;
  aviso: string;
  screen: ScreenMode;
  bg: string;
  dim: number;
  videoUrl: string | null;
  fontSize: number;
  orderId: string | null;
  orderItemId: string | null;
}

export interface Part { tag: string; text: string }
export interface Song { id: string; type: "musica" | "biblia"; title: string; author: string; key: string; parts: Part[]; _dirty?: boolean }
export interface OrderItem { id: string; kind: "musica" | "biblia" | "slides" | "root" | "envelope" | "enquete" | "aviso"; title: string; refId: string; text: string }
export interface Order { id: string; date: string; title: string; items: OrderItem[]; byName?: string; updated?: number }
export interface Deck { id: string; title: string; source: string; slides: string[]; count: number }
export interface Quiz { id: string; title: string; questions: { text: string; options: string[]; correct: number[]; timeLimit: number }[] }

export interface RootView {
  gameId: string; code: string; title: string; quizId: string | null;
  phase: RootPhase | string; index: number; total: number;
  players: number; answered: number; counts: number[] | null; rightCount: number | null;
  question: { text: string; options: string[]; timeLimit: number } | null;
  top: { nickname: string; score: number }[];
}
export interface CloudView {
  mode?: string;
  poll?: { question: string; options: string[]; counts: number[]; total: number; status: string } | null;
  envelope?: { title: string; phase: string; letters: number } | null;
  checkin?: { title: string; okCount: number } | null;
}

/** O que os celulares recebem (sem PIN e sem respostas certas). */
export interface PhoneView extends LiveState {
  songTitle: string;
  parts: Part[];
  current: Part | null;
  next: Part | null;
  deckTitle: string;
  slideCount: number;
  order: { id: string; title: string; items: { id: string; kind: OrderItem["kind"]; title: string }[] } | null;
  songs: { id: string; title: string; type: string; count: number }[];
  root: RootView | null;
  cloud: CloudView;
  quizzes: { id: string; title: string; count: number }[];
  decks: { id: string; title: string; count: number }[];
  roomName?: string;
  account?: string | null;
  online: boolean;
  at: number;
}

export type Command =
  | { type: "lyrics.go"; songId: string; index: number }
  | { type: "lyrics.next" }
  | { type: "lyrics.prev" }
  | { type: "screen.mode"; mode: ScreenMode }
  | { type: "screen.bg"; id: string }
  | { type: "screen.dim"; level: 0 | 20 | 40 | 60 | 80 }
  | { type: "screen.video"; url: string }
  | { type: "screen.fontSize"; size: number }
  | { type: "order.goto"; itemId: string }
  | { type: "root.open"; quizId: string }
  | { type: "root.phase"; phase: RootPhase }
  | { type: "root.question"; index: number }
  | { type: "root.end" }
  | { type: "slides.go"; deckId: string; index: number }
  | { type: "aviso.show"; text: string }
  | { type: "envelope.open"; title?: string }
  | { type: "envelope.next" }
  | { type: "poll.show"; question: string; options: string[] }
  | { type: "checkin.show" }
  | { type: "cloud.back" };
