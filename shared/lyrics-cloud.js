/**
 * Conexão com a nuvem da Base (api-base.bylab21.com). Roda no programa (Node) e no navegador.
 *
 * Só conexões de saída: chamadas RPC e o tempo real (Server-Sent Events) do servidor.
 * Se a internet cair, tudo continua na rede local; quando ela volta, a conexão se
 * refaz sozinha (espera crescente: 1 s, 2 s, 4 s... até 30 s).
 */
export function createCloud({ apiUrl, secrets, onTopics, onStatus, log = () => {} }) {
  const api = String(apiUrl || "").replace(/\/$/, "");
  let device = secrets.get("device"); // { id, token, nickname }
  let online = false;
  let stopped = false;
  let streamAbort = null;

  const setOnline = (v) => {
    if (v !== online) {
      online = v;
      onStatus?.({ online });
    }
  };

  async function rpc(op, args = {}, { auth = true, timeout = 10_000 } = {}) {
    if (!api) throw Object.assign(new Error("Nuvem não configurada."), { status: 0 });
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeout);
    let res;
    try {
      res = await fetch(`${api}/api/rpc/${op}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(auth && device ? { "x-device-id": device.id, "x-device-key": device.token } : {}) },
        body: JSON.stringify(args),
        signal: ac.signal,
      });
    } catch {
      setOnline(false);
      throw Object.assign(new Error("Sem internet."), { status: 0 });
    } finally {
      clearTimeout(t);
    }
    setOnline(true);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error || `Erro ${res.status}`), { status: res.status });
    return json.result;
  }

  async function download(path) {
    const url = /^https?:/.test(path) ? path : `${api}${path}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Imagem ${res.status}`);
    return { type: res.headers.get("content-type") || "image/jpeg", bytes: new Uint8Array(await res.arrayBuffer()) };
  }

  /**
   * Sobe um arquivo grande (vídeo de até 50 MB) em pedaços de 4 MB.
   * Devolve o endereço curto (/api/files/<id>).
   */
  async function upload(bytes, mime) {
    if (!api || !device) throw new Error("Entre na conta da liderança.");
    const auth = { "x-device-id": device.id, "x-device-key": device.token };
    const start = await fetch(`${api}/api/files/big`, { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ mime, size: bytes.length }) });
    const j = await start.json().catch(() => ({}));
    if (!start.ok) throw new Error(j.error || `Erro ${start.status}`);
    const { id, chunk } = j.result;
    for (let n = 0, off = 0; off < bytes.length; n++, off += chunk) {
      const r = await fetch(`${api}/api/files/big/${id}/${n}`, { method: "PUT", headers: { "content-type": "application/octet-stream", ...auth }, body: bytes.subarray(off, off + chunk) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Erro ${r.status}`);
    }
    return `/api/files/${id}`;
  }

  /** Tempo real: avisa os tópicos que mudaram (songs, screens, root_games...). */
  async function stream() {
    let after = 0;
    let wait = 1000;
    while (!stopped) {
      if (!api) return;
      streamAbort = new AbortController();
      try {
        const res = await fetch(`${api}/api/stream?after=${after}`, { signal: streamAbort.signal, headers: { accept: "text/event-stream" } });
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        setOnline(true);
        wait = 1000;
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let first = true;
        // Sem nada em 40 s (o servidor manda ping a cada 15 s): a conexão caiu.
        let idle = setTimeout(() => streamAbort.abort(), 40_000);
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          clearTimeout(idle);
          idle = setTimeout(() => streamAbort.abort(), 40_000);
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            const chunk = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const line = chunk.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              const msg = JSON.parse(line.slice(6));
              after = msg.version;
              onTopics?.(first ? ["*"] : msg.topics ?? ["*"]);
              first = false;
            } catch {
              /* ignora */
            }
          }
        }
        clearTimeout(idle);
      } catch (e) {
        if (stopped) return;
        log("nuvem: tempo real caiu", e.message);
      }
      setOnline(false);
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(30_000, wait * 2);
    }
  }

  return {
    get online() {
      return online;
    },
    get device() {
      return device;
    },
    get configured() {
      return !!api;
    },
    rpc,
    download,
    upload,
    async login(email, password) {
      const r = await rpc("login", { email, password }, { auth: false });
      if (!r.me.perms.includes("telao")) throw Object.assign(new Error("Sua conta não tem a tag para comandar o telão (peça para a Diretoria)."), { status: 403 });
      device = { id: r.me.id, token: r.token, nickname: r.me.nickname };
      secrets.set("device", device);
      return device;
    },
    async logout() {
      if (device) await rpc("logout", { token: device.token }).catch(() => undefined);
      device = null;
      secrets.set("device", null);
    },
    start() {
      stream();
    },
    stop() {
      stopped = true;
      streamAbort?.abort();
    },
    poke() {
      // Reconecta já (por exemplo, depois de entrar na conta).
      streamAbort?.abort();
    },
  };
}
