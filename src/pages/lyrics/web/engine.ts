/**
 * Base Lyrics no navegador: o mesmo motor do programa (shared/lyrics-engine.js),
 * com a conta do app, IndexedDB no lugar do SQLite e os slides direto da nuvem.
 * Os celulares controlam pela internet (/r/<sala>); não há Wi-Fi local.
 */
// @ts-expect-error módulo JS compartilhado
import { createEngineCore } from "../../../../shared/lyrics-engine.js";
import { getIdentity } from "../../../data/api";
import { openWebStore } from "./store";
import type { Command, PhoneView, Snapshot } from "../../../../lyrics/renderer/src/types";

type Ack = { ok: boolean; error?: string };
export interface WebEngine {
  apply: (cmd: Command, source?: { role: string; name?: string }) => Promise<Ack>;
  actions: Record<string, (args?: Record<string, unknown>) => Promise<unknown>>;
  snapshot: () => Promise<Snapshot>;
  phoneView: () => PhoneView;
  subscribe: (fn: () => void) => () => void;
  stop: () => void;
}

const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const KEY = "baselyrics:web:screenKey";

function screenKey() {
  let k = localStorage.getItem(KEY);
  if (!k) {
    const b = new Uint8Array(32);
    crypto.getRandomValues(b);
    k = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY, k);
  }
  return k;
}

/** Slides: os endereços da nuvem servem direto (o navegador guarda no cache). */
async function prepareDeck(p: { slides: string[] }) {
  return p.slides.map((s) => (/^(data:|https?:)/.test(s) ? s : `${API}${s}`));
}

/** Vídeo do fundo: no navegador toca direto da nuvem (o navegador guarda no cache). */
async function prepareVideo(url: string) {
  if (url.startsWith("local:")) throw new Error("Esse vídeo está só no programa do computador.");
  return `${API}${url}`;
}

export async function createWebEngine(nickname: string): Promise<WebEngine> {
  const ident = getIdentity();
  if (!API || !ident) throw new Error("Entre na sua conta do app para usar o Base Lyrics no navegador.");
  const device = { id: ident.id, token: ident.token, nickname };
  const store = await openWebStore();
  return createEngineCore({
    store,
    apiUrl: API,
    appUrl: location.origin,
    secrets: { get: (k: string) => (k === "device" ? device : null), set: () => undefined },
    screenKey: screenKey(),
    prepareDeck,
    prepareVideo,
    lanUrl: null,
    platform: "web",
    allowLogin: false,
    log: () => undefined,
  });
}
