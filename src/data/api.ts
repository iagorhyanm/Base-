/**
 * TRANSPORTE: fala com o servidor da Base (Hostinger) ou, sem VITE_API_URL,
 * roda o núcleo no próprio navegador (modo demo, uma máquina só).
 *
 * Também cuida de:
 *  - sessão da conta neste aparelho (entra com e-mail e senha);
 *  - relógio do servidor (diferença entre o relógio do aparelho e o do servidor);
 *  - avisos de mudança em tempo real.
 */
// @ts-expect-error módulo JS compartilhado com o servidor
import { createCore } from "../../shared/core.js";
import { createDemoStore, demoChannel, onDemoChange } from "./demo-store";

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
export const MODE: "remote" | "demo" = API_URL ? "remote" : "demo";

// ---------------------------------------------------------------- sessão

/**
 * No servidor, a sessão fica no localStorage (vale para todas as abas).
 * No modo demo, cada aba tem a sua (sessionStorage), para dar para testar
 * várias contas com várias abas.
 */
const idStore: Storage = MODE === "demo" ? sessionStorage : localStorage;
const ID_KEY = "base21:sessao";
type Identity = { id: string; token: string };

export function getIdentity(): Identity | null {
  try {
    return JSON.parse(idStore.getItem(ID_KEY) || "null");
  } catch {
    return null;
  }
}
export function saveIdentity(ident: Identity) {
  idStore.setItem(ID_KEY, JSON.stringify(ident));
}
export function forgetIdentity() {
  idStore.removeItem(ID_KEY);
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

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

/** Modo demo: senha com sal + SHA-256 (só para testar numa máquina; o servidor usa scrypt). */
const demoCore =
  MODE === "demo"
    ? createCore(createDemoStore(), {
        sha256,
        hashPassword: async (pw: string) => {
          const salt = crypto.randomUUID();
          return ["demo", salt, await sha256(salt + pw)].join("$");
        },
        verifyPassword: async (pw: string, stored: string) => {
          const [, salt, h] = String(stored).split("$");
          return (await sha256(salt + pw)) === h;
        },
        firstIsDirector: true,
        // Modo demo: segredo fixo e público, só para testar numa máquina. No servidor o segredo é CHECKIN_SECRET.
        hmac: async (text: string) => {
          const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("base21-demo"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
          const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
          return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
        },
      })
    : null;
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
  if (MODE === "demo") {
    seeded ??= demoCore.ensureSeed();
    await seeded;
    const ctx = await demoCore.context(ident?.id, ident?.token);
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
        ...(ident ? { "x-device-id": ident.id, "x-device-key": ident.token } : {}),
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
    headers: { "content-type": blob.type || "image/jpeg", "x-device-id": ident.id, "x-device-key": ident.token },
    body: blob,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new CallError(res.status, json.error || "Não deu para enviar a imagem.");
  return API_URL + json.result.url;
}

/**
 * Envia um arquivo grande (vídeo de fundo até 50 MB, fundo do quiz até 10 MB) em pedaços de 4 MB.
 * Devolve o endereço curto (/api/files/<id>). `onProgress` recebe de 0 a 1.
 */
export async function uploadBig(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  if (MODE === "demo") {
    onProgress?.(1);
    if (!file.type.startsWith("image/")) return URL.createObjectURL(file);
    return await new Promise<string>((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => no(new CallError(400, "Não deu para ler a imagem."));
      r.readAsDataURL(file);
    });
  }
  const ident = getIdentity()!;
  const auth = { "x-device-id": ident.id, "x-device-key": ident.token };
  const fail = async (res: Response) => {
    const j = await res.json().catch(() => ({}));
    throw new CallError(res.status, j.error || "Não deu para enviar o arquivo.");
  };
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/files/big`, { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ mime: file.type, size: file.size }) });
  } catch {
    throw new CallError(0, "Sem internet. Tente de novo.");
  }
  if (!res.ok) await fail(res);
  const { id, chunk, url } = (await res.json()).result as { id: string; chunk: number; url: string };
  const total = Math.ceil(file.size / chunk);
  for (let n = 0; n < total; n++) {
    const body = file.slice(n * chunk, (n + 1) * chunk);
    let r: Response | null = null;
    for (let tries = 0; tries < 3 && !r?.ok; tries++) {
      r = await fetch(`${API_URL}/api/files/big/${id}/${n}`, { method: "PUT", headers: { "content-type": "application/octet-stream", ...auth }, body }).catch(() => null);
      if (r && r.status >= 400 && r.status < 500) await fail(r);
    }
    if (!r?.ok) throw new CallError(0, "A internet caiu no meio do envio. Tente de novo.");
    onProgress?.((n + 1) / total);
  }
  return url;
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

// ---------------------------------------------------------------- integração com o Canva

/** Rotas /api/canva/* do servidor (só existem com a integração configurada). */
export async function canvaCall<T = unknown>(path: string, body?: Record<string, unknown>): Promise<T> {
  if (MODE === "demo") throw new CallError(400, "A importação do Canva só funciona com o servidor da Base.");
  const ident = getIdentity();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/canva/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(ident ? { "x-device-id": ident.id, "x-device-key": ident.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CallError(0, "Sem internet. Tente de novo.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new CallError(res.status, json.error || "O Canva não respondeu. Tente de novo.");
  return json.result as T;
}
