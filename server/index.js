/**
 * SERVIDOR DA BASE JOVEM (Node, sem framework) — roda na Hostinger.
 *
 * Variáveis de ambiente:
 *   DB_HOST (127.0.0.1), DB_PORT (3306), DB_USER, DB_PASSWORD, DB_NAME
 *   COORD_PIN       PIN do coordenador (o mesmo de VITE_COORD_PIN no app)
 *   ALLOWED_ORIGINS endereços do app separados por vírgula (ex.: https://base.bylab21.com)
 *   PORT            porta (a Hostinger define sozinha)
 *
 * Rotas:
 *   GET  /api/health
 *   POST /api/rpc/:op        operações do núcleo (shared/core.js)
 *   GET  /api/stream?after=N tempo real (Server-Sent Events)
 *   POST /api/files          envia uma imagem (corpo = bytes da imagem)
 *   GET  /api/files/:id      mostra a imagem
 */
import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { createCore, ApiError, COORD_OPS, newId } from "../shared/core.js";
import { createMysqlStore } from "./mysql-store.js";

const env = process.env;
const COORD_PIN = env.COORD_PIN || "2121";
const ORIGINS = (env.ALLOWED_ORIGINS || "https://base.bylab21.com,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim());

// Sem "await" no topo: a Hostinger (LiteSpeed) carrega este arquivo com require().
let store;
let core;
const ready = (async () => {
  store = await createMysqlStore({
    host: env.DB_HOST || "127.0.0.1",
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  core = createCore(store);
  await core.ensureSeed();
  lastVersion = await store.latestVersion();
})();
ready.catch((e) => console.error("Falha ao abrir o banco:", e));

const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const keyCache = new Map(); // deviceId -> hash da chave (evita consultar o banco a cada pedido)

async function context(req) {
  const id = req.headers["x-device-id"];
  const key = req.headers["x-device-key"];
  const pin = req.headers["x-coord-pin"];
  const ctx = { device: null, coord: false };
  if (typeof pin === "string" && pin.length === COORD_PIN.length) {
    ctx.coord = timingSafeEqual(Buffer.from(pin), Buffer.from(COORD_PIN));
  }
  if (typeof id === "string" && typeof key === "string") {
    const dev = await store.getDevice(id);
    if (dev && dev.keyHash === sha(key)) {
      ctx.device = dev;
      keyCache.set(id, dev.keyHash);
    }
  }
  return ctx;
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "content-type, x-device-id, x-device-key, x-coord-pin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new ApiError(413, "Arquivo grande demais."));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// ---------------------------------------------------------------- tempo real
// Cada processo consulta a tabela `changes` a cada 400 ms e avisa os aparelhos conectados.
// Funciona mesmo que a Hostinger rode mais de um processo do servidor.
const streams = new Set();
let lastVersion = 0;
setInterval(async () => {
  if (!streams.size || !store) return;
  try {
    const ch = await store.changesAfter(lastVersion);
    if (ch.version !== lastVersion) {
      lastVersion = ch.version;
      for (const s of streams) if (s.after < ch.version) push(s, ch);
    }
  } catch {
    /* tenta de novo */
  }
}, 400);
setInterval(() => {
  for (const s of streams) s.res.write(`: ping ${Date.now()}\n\n`);
}, 15_000);
setInterval(() => store?.trimChanges().catch(() => undefined), 3600_000);

function push(s, ch) {
  s.after = ch.version;
  s.res.write(`data: ${JSON.stringify({ version: ch.version, topics: ch.topics, now: Date.now() })}\n\n`);
}

// ---------------------------------------------------------------- rotas

const server = createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  const url = new URL(req.url, "http://x");
  const path = url.pathname.replace(/^\/api/, "") || "/";
  try {
    if (path === "/health" || path === "/") {
      const db = await ready.then(() => true, () => false);
      return send(res, db ? 200 : 503, { ok: db, now: Date.now() });
    }
    await ready;

    if (req.method === "POST" && path.startsWith("/rpc/")) {
      const op = path.slice(5);
      const fn = core.ops[op];
      if (!fn) return send(res, 404, { error: "Operação desconhecida." });
      const ctx = await context(req);
      if (COORD_OPS.includes(op) && !ctx.coord) return send(res, 403, { error: "PIN do coordenador inválido." });
      const raw = await readBody(req, 2_000_000);
      const args = raw.length ? JSON.parse(raw.toString("utf8")) : {};
      if (op === "register") args.keyHash = sha(args.key ?? "");
      const result = await fn(ctx, args);
      return send(res, 200, { result, now: Date.now() });
    }

    if (req.method === "GET" && path === "/stream") {
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-store, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      });
      const s = { res, after: Number(url.searchParams.get("after")) || 0 };
      res.write(`retry: 3000\n\n`);
      const ch = await store.changesAfter(s.after);
      push(s, ch);
      streams.add(s);
      req.on("close", () => streams.delete(s));
      return;
    }

    if (req.method === "POST" && path === "/files") {
      const ctx = await context(req);
      if (!ctx.device) return send(res, 401, { error: "Aparelho não identificado." });
      const mime = String(req.headers["content-type"] || "");
      if (!/^image\/(jpeg|png|webp|gif)$/.test(mime)) return send(res, 400, { error: "Só imagens." });
      const body = await readBody(req, 4_000_000);
      const id = newId();
      await store.putFile({ id, device: ctx.device.id, mime, body, created: Date.now() });
      return send(res, 200, { result: { url: `/api/files/${id}` }, now: Date.now() });
    }

    if (req.method === "GET" && path.startsWith("/files/")) {
      const f = await store.getFile(path.slice(7));
      if (!f) return send(res, 404, { error: "Não encontrado." });
      res.writeHead(200, { "content-type": f.mime, "cache-control": "public, max-age=31536000, immutable" });
      return res.end(f.body);
    }

    send(res, 404, { error: "Rota desconhecida." });
  } catch (e) {
    if (e instanceof ApiError) return send(res, e.status, { error: e.message });
    if (e instanceof SyntaxError) return send(res, 400, { error: "JSON inválido." });
    console.error(e);
    send(res, 500, { error: "Erro no servidor." });
  }
});

const port = Number(env.PORT || 3001);
server.listen(port, () => console.log(`Base Jovem: servidor na porta ${port}`));
