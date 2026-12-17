/**
 * Servidor local do Base Lyrics (porta 3021). Funciona sem internet.
 *
 *   /operador  janela do operador (só no notebook, com a chave local)
 *   /telao     janela do telão (só no notebook, com a chave local)
 *   /r         controle remoto para o celular no Wi-Fi da igreja (entra com PIN)
 *   /media/... imagens dos slides e vídeos do fundo (com Range)
 *   /video     POST: "+ vídeo" do operador (só no notebook, com a chave local)
 *   /ws        tempo real (WebSocket)
 *
 * Celular: no máximo 5 tentativas de PIN por minuto (por endereço).
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import { join, extname, normalize } from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { WebSocketServer } from "ws";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webm": "video/webm" };
const PAGES = { "/operador": "operador.html", "/telao": "telao.html", "/r": "remote.html", "/r/": "remote.html" };

export function startLocalServer({ engine, rendererDir, port = 3021, host = "0.0.0.0", log = console.log }) {
  const localKey = randomBytes(24).toString("hex");
  const sameKey = (k) => {
    const a = Buffer.from(String(k ?? ""));
    const b = Buffer.from(localKey);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const tries = new Map(); // ip -> [horários das tentativas erradas]
  const tokens = new Map(); // token -> { role, name, pins }
  const pinsNow = () => JSON.stringify(engine.pins());

  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let path = url.pathname;
    if (path === "/") {
      res.writeHead(302, { location: "/r" });
      return res.end();
    }
    if (path.startsWith("/media/")) {
      const f = engine.mediaPath(decodeURIComponent(path.slice(7)));
      if (!f) return notFound(res);
      const size = statSync(f).size;
      const type = TYPES[extname(f)] ?? "application/octet-stream";
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
      if (m && (m[1] || m[2])) {
        const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
        const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
        if (start > end) {
          res.writeHead(416, { "content-range": `bytes */${size}` });
          return res.end();
        }
        res.writeHead(206, { "content-type": type, "content-length": end - start + 1, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes" });
        return createReadStream(f, { start, end }).pipe(res);
      }
      res.writeHead(200, { "content-type": type, "content-length": size, "accept-ranges": "bytes", "cache-control": "public, max-age=86400" });
      return createReadStream(f).pipe(res);
    }
    if (path === "/video" && req.method === "POST") {
      const ip = req.socket.remoteAddress ?? "";
      const local = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
      const mime = String(req.headers["content-type"] ?? "");
      const json = (code, body) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (!local || !sameKey(url.searchParams.get("k"))) return json(403, { error: "Só no notebook." });
      if (!/^video\/(mp4|webm)$/.test(mime)) return json(400, { error: "Só vídeo MP4 ou WebM." });
      const parts = [];
      let size = 0;
      req.on("data", (c) => {
        size += c.length;
        if (size > 50 * 1024 * 1024) {
          json(413, { error: "Vídeo grande demais (até 50 MB)." });
          req.destroy();
        } else parts.push(c);
      });
      req.on("end", async () => {
        if (res.writableEnded) return;
        try {
          json(200, await engine.importVideo(Buffer.concat(parts), mime));
        } catch (e) {
          json(500, { error: e.message });
        }
      });
      return;
    }
    if (path === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ ok: true, app: "base-lyrics" }));
    }
    const page = PAGES[path];
    const file = page ? join(rendererDir, page) : join(rendererDir, normalize(path).replace(/^(\.\.[/\\])+/, ""));
    if (!file.startsWith(rendererDir) || !existsSync(file) || statSync(file).isDirectory()) return notFound(res);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": page ? "no-store" : "public, max-age=3600" });
    res.end(readFileSync(file));
  });
  const notFound = (res) => {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Não encontrado.");
  };

  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 256 * 1024 });
  const clients = new Set();
  const countPhones = () => engine.setPhones([...clients].filter((c) => c.role === "operador" || c.role === "lider").length);

  async function sendTo(c) {
    if (c.ws.readyState !== 1) return;
    if (c.role === "local") c.ws.send(JSON.stringify({ type: "snapshot", ...(await engine.snapshot()) }));
    else if (c.role) c.ws.send(JSON.stringify({ type: "state", role: c.role, view: engine.phoneView() }));
  }
  let pending = null;
  engine.subscribe(() => {
    // Junta várias mudanças seguidas num envio só (no mesmo "tick").
    if (pending) return;
    pending = setImmediate(async () => {
      pending = null;
      for (const c of clients) await sendTo(c).catch(() => undefined);
    });
  });

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url, "http://x");
    const ip = req.socket.remoteAddress ?? "";
    const isLocalIp = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
    const c = { ws, role: null, name: "" };
    clients.add(c);
    if (isLocalIp && sameKey(url.searchParams.get("k"))) {
      c.role = "local";
      sendTo(c);
    }
    const reply = (msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

    ws.on("message", async (buf) => {
      let msg;
      try {
        msg = JSON.parse(buf.toString("utf8"));
      } catch {
        return;
      }
      if (msg.type === "hello" && !c.role) {
        const t = msg.token ? tokens.get(msg.token) : null;
        if (t && t.pins === pinsNow()) {
          Object.assign(c, t);
        } else if (msg.token && !msg.pin) {
          return reply({ type: "hello", ok: false, expired: true, error: "Entre com o PIN." });
        } else {
          const now = Date.now();
          const list = (tries.get(ip) ?? []).filter((t) => now - t < 60_000);
          if (list.length >= 5) return reply({ type: "hello", ok: false, error: "Muitas tentativas. Espere um minuto." });
          const pins = engine.pins();
          const pin = String(msg.pin ?? "");
          const role = pin === pins.op ? "operador" : pin === pins.leader ? "lider" : null;
          if (!role) {
            list.push(now);
            tries.set(ip, list);
            return reply({ type: "hello", ok: false, error: "PIN errado." });
          }
          const token = randomBytes(24).toString("hex");
          tokens.set(token, { role, name: String(msg.name ?? "").slice(0, 30) || "Celular", pins: pinsNow() });
          Object.assign(c, tokens.get(token));
          reply({ type: "hello", ok: true, token, role });
        }
        if (t) reply({ type: "hello", ok: true, token: msg.token, role: c.role });
        countPhones();
        return sendTo(c);
      }
      if (!c.role || (c.role !== "local" && c.pins !== pinsNow())) {
        c.role = null;
        return reply({ type: "ack", reqId: msg.reqId, ok: false, expired: true, error: "Entre com o PIN." });
      }
      if (msg.type === "cmd") {
        const r = await engine.apply(msg.cmd, { role: c.role, name: c.name });
        return reply({ type: "ack", reqId: msg.reqId, ...r });
      }
      if (msg.type === "action" && c.role === "local") {
        const fn = engine.actions[msg.name];
        if (!fn) return reply({ type: "ack", reqId: msg.reqId, ok: false, error: "Ação desconhecida." });
        try {
          const result = await fn(msg.args ?? {});
          reply({ type: "ack", reqId: msg.reqId, ok: true, result });
        } catch (e) {
          reply({ type: "ack", reqId: msg.reqId, ok: false, error: e.message });
        }
      }
    });
    ws.on("close", () => {
      clients.delete(c);
      countPhones();
    });
  });


  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      log(`Base Lyrics: servidor local na porta ${port}`);
      resolve({ port, localKey, close: () => new Promise((r) => { wss.close(); server.close(() => r()); }) });
    });
  });
}
