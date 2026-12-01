/**
 * TRANSPORTE: fala com o servidor da Base (Hostinger) ou, sem VITE_API_URL,
 * roda o núcleo no próprio navegador (modo demo, uma máquina só).
 *
 * Também cuida de:
 *  - identidade do aparelho (deviceId + chave secreta, sem login);
 *  - PIN do coordenador;
 *  - relógio do servidor (diferença entre o relógio do aparelho e o do servidor);
 *  - avisos de mudança em tempo real.
 */
// @ts-expect-error módulo JS compartilhado com o servidor
import { createCore, COORD_OPS } from "../../shared/core.js";
import { createDemoStore, demoChannel, onDemoChange } from "./demo-store";

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
export const MODE: "remote" | "demo" = API_URL ? "remote" : "demo";
export const COORD_PIN = (import.meta.env.VITE_COORD_PIN as string | undefined) || "2121";

// ---------------------------------------------------------------- identidade

/**
 * No servidor, o aparelho fica no localStorage (vale para todas as abas).
 * No modo demo, cada aba é um "aparelho" (sessionStorage), para dar para testar
 * dois jogadores com duas abas.
 */
const idStore: Storage = MODE === "demo" ? sessionStorage : localStorage;
const ID_KEY = "base21:aparelho";
type Identity = { id: string; key: string };

export function getIdentity(): Identity | null {
  try {
    return JSON.parse(idStore.getItem(ID_KEY) || "null");
  } catch {
    return null;
  }
}
function newIdentity(): Identity {
  const ident = { id: crypto.randomUUID(), key: crypto.randomUUID() + crypto.randomUUID() };
  idStore.setItem(ID_KEY, JSON.stringify(ident));
  return ident;
}
export function forgetIdentity() {
  idStore.removeItem(ID_KEY);
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------- coordenador (PIN por aba)

const PIN_KEY = "base21:pin";
export const getPin = () => sessionStorage.getItem(PIN_KEY) || "";
export function setPin(pin: string | null) {
  if (pin) sessionStorage.setItem(PIN_KEY, pin);
  else sessionStorage.removeItem(PIN_KEY);
}
/** Confere o PIN digitado. Não é segurança de verdade: só evita clique acidental. */
export const checkPin = (pin: string) => pin === COORD_PIN;

// ---------------------------------------------------------------- relógio do servidor

let offset = 0; // servidor - aparelho (ms)
let bestRtt = Infinity;
function learnClock(serverNow: number, sentAt: number) {
  const rtt = Date.now() - sentAt;
  if (rtt <= bestRtt + 50) {
    bestRtt = Math.min(bestRtt, rtt);
    offset = serverNow + rtt / 2 - Date.now();
  }
}
/** Hora do servidor, calculada no aparelho. Use para todo cronômetro. */
export const serverNow = () => Date.now() + offset;

// ---------------------------------------------------------------- chamadas

const demoCore = MODE === "demo" ? createCore(createDemoStore()) : null;
let seeded: Promise<unknown> | null = null;

export class CallError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function call<T = unknown>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  const ident = getIdentity();
  if (op === "register") {
    const me = ident ?? newIdentity();
    args = { ...args, id: me.id, key: me.key };
  }
  if (MODE === "demo") {
    seeded ??= demoCore.ensureSeed();
    await seeded;
    const store = createDemoStore();
    const ctx: { device: unknown; coord: boolean } = { device: null, coord: getPin() === COORD_PIN };
    const id = getIdentity();
    if (id) {
      const dev = await store.getDevice(id.id);
      if (dev && dev.keyHash === (await sha256(id.key))) ctx.device = dev;
    }
    if (op === "register") args = { ...args, keyHash: await sha256(String(args.key)) };
    if (COORD_OPS.includes(op) && !ctx.coord) throw new CallError(403, "PIN do coordenador inválido.");
    try {
      return (await demoCore.ops[op](ctx, args)) as T;
    } catch (e) {
      const err = e as { status?: number; message: string };
      throw new CallError(err.status ?? 500, err.message);
    }
  }
  const sentAt = Date.now();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/rpc/${op}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(ident || op === "register" ? { "x-device-id": getIdentity()!.id, "x-device-key": getIdentity()!.key } : {}),
        ...(getPin() ? { "x-coord-pin": getPin() } : {}),
      },
      body: JSON.stringify(args),
    });
  } catch {
    throw new CallError(0, "Sem internet. Tente de novo.");
  }
  const json = await res.json().catch(() => ({}));
  if (json.now) learnClock(json.now, sentAt);
  if (!res.ok) throw new CallError(res.status, json.error || "Não deu para salvar. Tente de novo.");
  return json.result as T;
}

/** Envia uma imagem. Devolve o endereço para guardar no post/perfil/quiz. */
export async function uploadImage(dataUrl: string): Promise<string> {
  if (MODE === "demo") return dataUrl;
  const blob = await (await fetch(dataUrl)).blob();
  const ident = getIdentity()!;
  const res = await fetch(`${API_URL}/api/files`, {
    method: "POST",
    headers: { "content-type": blob.type || "image/jpeg", "x-device-id": ident.id, "x-device-key": ident.key },
    body: blob,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new CallError(res.status, json.error || "Não deu para enviar a imagem.");
  return API_URL + json.result.url;
}

/** Endereço completo de uma imagem guardada (relativa ao servidor). */
export const fileUrl = (u?: string) => (!u ? undefined : u.startsWith("/api/") ? `${API_URL}${u}` : u);

// ---------------------------------------------------------------- tempo real

/**
 * Avisa quais tópicos (coleções) mudaram. No servidor usa Server-Sent Events;
 * se a conexão não abrir, consulta "o que mudou?" a cada 1,5 s.
 * No modo demo usa o BroadcastChannel.
 */
export function onChanges(cb: (topics: string[]) => void) {
  if (MODE === "demo") {
    demoChannel?.addEventListener("message", (e) => cb(e.data?.topics ?? []));
    onDemoChange(cb);
    window.addEventListener("storage", (e) => e.key?.startsWith("base21:demo") && cb(["*"]));
    return;
  }
  let version = 0;
  let polling: ReturnType<typeof setInterval> | null = null;
  const handle = (d: { version: number; topics: string[]; now?: number }, sentAt?: number) => {
    if (d.now && sentAt) learnClock(d.now, sentAt);
    if (version && d.version > version && d.topics.length) cb(d.topics);
    if (d.version > version) version = d.version;
  };
  const startPolling = () => {
    if (polling) return;
    polling = setInterval(async () => {
      if (document.visibilityState === "hidden") return;
      const sentAt = Date.now();
      try {
        handle(await call("sync", { after: version }), sentAt);
      } catch {
        /* sem rede: tenta de novo */
      }
    }, 1500);
  };
  const startStream = async () => {
    try {
      const first = await call<{ version: number }>("sync", { after: 0 });
      version = first.version;
    } catch {
      /* segue */
    }
    // O que mudou entre a primeira busca de dados e este ponto não chega pelo
    // tempo real: atualiza tudo uma vez para não perder nada.
    cb(["*"]);
    if (typeof EventSource === "undefined") return startPolling();
    const es = new EventSource(`${API_URL}/api/stream?after=${version}`);
    let opened = false;
    const timeout = setTimeout(() => !opened && (es.close(), startPolling()), 6000);
    es.onmessage = (e) => {
      opened = true;
      clearTimeout(timeout);
      if (polling) {
        clearInterval(polling);
        polling = null;
      }
      handle(JSON.parse(e.data));
    };
    es.onerror = () => {
      // O navegador tenta reconectar sozinho; enquanto isso, consulta.
      if (es.readyState === EventSource.CLOSED || !opened) startPolling();
    };
  };
  startStream();
}
