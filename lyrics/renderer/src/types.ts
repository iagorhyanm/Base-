export * from "../../../src/pages/lyrics/types";
import type { LiveState, Song, Order, Deck, Quiz, RootView, CloudView } from "../../../src/pages/lyrics/types";

export interface Status {
  online: boolean;
  configured: boolean;
  loggedIn: boolean;
  account: string | null;
  lastSyncAt: number | null;
  lastOrderChange: number | null;
  outbox: number;
  room: { id: string; code: string; name: string } | null;
  phones: number;
  lanUrl: string | null;
  platform?: "desktop" | "web";
  cloudUrl: string | null;
  lastError: string;
  pins: { op: string; leader: string; day?: string };
  screenKey: string;
  appUrl: string | null;
  qrLan: string | null;
  qrCloud: string | null;
  videoSrc?: string | null;
  videoLoading?: boolean;
}

export interface Snapshot {
  state: LiveState;
  lib: { songs: Record<string, Song>; orders: Record<string, Order>; decks: Record<string, Deck>; quizzes: Record<string, Quiz> };
  root: RootView | null;
  cloud: CloudView;
  status: Status;
}
