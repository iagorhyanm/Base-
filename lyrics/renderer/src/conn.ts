/**
 * Conexão das telas do Base Lyrics com o servidor local (WebSocket /ws).
 * Reconecta sozinha. As janelas do notebook entram com a chave local (?k=),
 * o celular entra com o PIN (e guarda o token para não pedir de novo).
 */
import { useEffect, useRef, useState } from "react";
import type { Command, PhoneView, Snapshot } from "./types";

type Ack = { ok: boolean; error?: string; result?: unknown; expired?: boolean };

export interface Conn {
  connected: boolean;
  snapshot: Snapshot | null;
  view: PhoneView | null;
  role: "local" | "operador" | "lider" | null;
  helloError: string;
  send: (cmd: Command) => Promise<Ack>;
  action: <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;
  login: (pin: string, name: string) => void;
  /** "+ vídeo" do fundo (só no operador). */
  uploadVideo?: (file: File, progress: (p: number) => void) => Promise<void>;
}

/** No programa: o arquivo vai para o servidor local, que guarda no disco e sobe para a nuvem. */
function uploadLocal(file: File, progress: (p: number) => void) {
  const k = new URLSearchParams(location.search).get("k") ?? "";
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", `/video?k=${encodeURIComponent(k)}`);
    x.setRequestHeader("content-type", file.type);
    x.upload.onprogress = (e) => e.lengthComputable && progress(e.loaded / e.total);
    x.onload = () => {
      let j: { error?: string } = {};
      try {
        j = JSON.parse(x.responseText);
      } catch {
        /* resposta vazia */
      }
      if (x.status === 200) resolve();
      else reject(new Error(j.error || "Não deu para guardar o vídeo."));
    };
    x.onerror = () => reject(new Error("Sem conexão com o programa."));
    x.send(file);
  });
}

const TOKEN_KEY = "baselyrics:token";

export function useConn(kind: "local" | "phone"): Conn {
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [view, setView] = useState<PhoneView | null>(null);
  const [role, setRole] = useState<Conn["role"]>(null);
  const [helloError, setHelloError] = useState("");
  const ws = useRef<WebSocket | null>(null);
  const waiting = useRef(new Map<number, (a: Ack) => void>());
  const seq = useRef(0);

  useEffect(() => {
    let stop = false;
    let wait = 500;
    let timer: ReturnType<typeof setTimeout>;
    const k = new URLSearchParams(location.search).get("k") ?? "";
    const open = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const sock = new WebSocket(`${proto}://${location.host}/ws${kind === "local" ? `?k=${encodeURIComponent(k)}` : ""}`);
      ws.current = sock;
      sock.onopen = () => {
        setConnected(true);
        wait = 500;
        if (kind === "phone") {
          let token: string | null = null;
          try {
            token = localStorage.getItem(TOKEN_KEY);
          } catch {
            /* sem armazenamento */
          }
          if (token) sock.send(JSON.stringify({ type: "hello", token }));
        } else setRole("local");
      };
      sock.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "snapshot") setSnapshot(msg);
        else if (msg.type === "state") {
          setView(msg.view);
          setRole(msg.role);
        } else if (msg.type === "hello") {
          if (msg.ok) {
            setHelloError("");
            setRole(msg.role);
            try {
              localStorage.setItem(TOKEN_KEY, msg.token);
            } catch {
              /* sem armazenamento */
            }
          } else {
            setRole(null);
            setHelloError(msg.expired ? "" : msg.error);
            try {
              localStorage.removeItem(TOKEN_KEY);
            } catch {
              /* sem armazenamento */
            }
          }
        } else if (msg.type === "ack") {
          if (msg.expired) setRole(null);
          waiting.current.get(msg.reqId)?.(msg);
          waiting.current.delete(msg.reqId);
        }
      };
      sock.onclose = () => {
        setConnected(false);
        for (const fn of waiting.current.values()) fn({ ok: false, error: "Sem conexão com o notebook." });
        waiting.current.clear();
        if (stop) return;
        timer = setTimeout(open, wait);
        wait = Math.min(5000, wait * 2);
      };
    };
    open();
    return () => {
      stop = true;
      clearTimeout(timer);
      ws.current?.close();
    };
  }, [kind]);

  const request = (msg: Record<string, unknown>) =>
    new Promise<Ack>((resolve) => {
      const sock = ws.current;
      if (!sock || sock.readyState !== 1) return resolve({ ok: false, error: "Sem conexão com o notebook." });
      const reqId = ++seq.current;
      waiting.current.set(reqId, resolve);
      sock.send(JSON.stringify({ ...msg, reqId }));
    });

  return {
    connected,
    snapshot,
    view,
    role,
    helloError,
    send: (cmd) => request({ type: "cmd", cmd }),
    action: async <T,>(name: string, args: Record<string, unknown> = {}) => {
      const r = await request({ type: "action", name, args });
      if (!r.ok) throw new Error(r.error || "Não deu certo.");
      return r.result as T;
    },
    login: (pin, name) => ws.current?.send(JSON.stringify({ type: "hello", pin, name })),
    uploadVideo: kind === "local" ? uploadLocal : undefined,
  };
}
