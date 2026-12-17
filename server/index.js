/**
 * SERVIDOR DA BASE JOVEM (Node, sem framework) — roda na Hostinger.
 *
 * Variáveis de ambiente:
 *   DB_HOST (127.0.0.1), DB_PORT (3306), DB_USER, DB_PASSWORD, DB_NAME
 *   DIRECTOR_PHONES telefones que recebem a tag Diretoria (separados por vírgula)
 *   CHECKIN_SECRET  segredo que assina os QR Codes de check-in (nunca vai para o app)
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT  notificações push
 *   ALLOWED_ORIGINS endereços do app separados por vírgula (ex.: https://base.bylab21.com)
 *   PORT            porta (a Hostinger define sozinha)
 *   CANVA_CLIENT_ID, CANVA_CLIENT_SECRET, CANVA_REDIRECT_URI, APP_URL
 *                   integração com o Canva (opcional; veja server/canva.js e o README)
 *
 * Rotas:
 *   GET  /api/health
 *   POST /api/rpc/:op        operações do núcleo (shared/core.js)
 *   GET  /api/stream?after=N tempo real (Server-Sent Events)
 *   POST /api/files          envia uma imagem (corpo = bytes da imagem)
 *   GET  /api/files/:id      mostra a imagem (ou o vídeo, com Range)
 *   POST /api/files/big      começa um arquivo grande { mime, size } -> { id, chunk }
 *   PUT  /api/files/big/:id/:n  um pedaço de 4 MB
 *   /api/canva/*             importar design do Canva pelo link (server/canva.js)
 */
import { createServer } from "node:http";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import webpush from "web-push";
import { createCore, ApiError, newId } from "../shared/core.js";
import { createMysqlStore } from "./mysql-store.js";
import { createCanva } from "./canva.js";

const env = process.env;
// Segredo que assina os QR Codes de check-in. Fica só aqui no servidor (variável CHECKIN_SECRET).
// Sem a variável, deriva um segredo estável da senha do banco (também só do servidor).
const CHECKIN_SECRET = env.CHECKIN_SECRET || createHash("sha256").update(`base21-checkin:${env.DB_PASSWORD ?? ""}`).digest("hex");
const ORIGINS = (env.ALLOWED_ORIGINS || "https://base.bylab21.com,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim());

// Sem "await" no topo: a Hostinger (LiteSpeed) carrega este arquivo com require().
let store;
let core;
let canva;
const ready = (async () => {
  store = await createMysqlStore({
    host: env.DB_HOST || "127.0.0.1",
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  core = createCore(store, {
    sha256: async (s) => sha(s),
    hmac: async (text) => createHmac("sha256", CHECKIN_SECRET).update(text).digest("hex"),
    hashPassword,
    verifyPassword,
    directorPhones: (env.DIRECTOR_PHONES || "").split(","),
    vapidPublicKey: env.VAPID_PUBLIC_KEY || null,
    onNotification: (doc) => sendPush(doc).catch((e) => console.error("push:", e.message)),
  });
  await core.ensureSeed();
  canva = createCanva({ store, core, env, readBody, send });
  lastVersion = await store.latestVersion();
})();
ready.catch((e) => console.error("Falha ao abrir o banco:", e));

function sha(s) {
  return createHash("sha256").update(String(s)).digest("hex");
}

// Senhas: scrypt com sal (nunca guardamos a senha em si).
function hashPassword(pw) {
  const salt = randomBytes(16);
  return new Promise((ok, err) =>
    scrypt(pw, salt, 32, (e, key) => (e ? err(e) : ok(["scrypt", salt.toString("hex"), key.toString("hex")].join("$")))),
  );
}
function verifyPassword(pw, stored) {
  const [kind, saltHex, keyHex] = String(stored).split("$");
  if (kind !== "scrypt") return Promise.resolve(false);
  return new Promise((ok) =>
    scrypt(pw, Buffer.from(saltHex, "hex"), 32, (e, key) => ok(!e && timingSafeEqual(key, Buffer.from(keyHex, "hex")))),
  );
}

// Notificações push (Web Push com chaves VAPID).
const pushOn = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
if (pushOn) webpush.setVapidDetails(env.VAPID_SUBJECT || "https://base.bylab21.com", env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);

/** Manda o push de uma notificação: para uma conta (ref) ou para todos (ref vazio). */
async function sendPush(doc) {
  if (!pushOn) return;
  const subs = await store.findDocs("push_subs", {});
  const targets = doc.ref ? subs.filter((s) => s.device === doc.ref) : subs.filter((s) => s.device !== doc.device);
  const payload = JSON.stringify({ title: doc.data.who || "Base 21", body: doc.data.text || "", url: doc.data.href || "/", tag: doc.id });
  await Promise.all(
    targets.map((s) =>
      webpush.sendNotification(s.data.subscription, payload, { TTL: 3600 }).catch(async (e) => {
        if (e.statusCode === 404 || e.statusCode === 410) await store.deleteDoc(s.id); // inscrição expirada
      }),
    ),
  );
}

function context(req) {
  return core.context(req.headers["x-device-id"], req.headers["x-device-key"]);
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "content-type, x-device-id, x-device-key");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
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
let ticking = false;
async function tick() {
  if (ticking || !streams.size || !store) return;
  ticking = true;
  try {
    const ch = await store.changesAfter(lastVersion);
    if (ch.version !== lastVersion) {
      lastVersion = ch.version;
      for (const s of streams) if (s.after < ch.version) push(s, ch);
    }
  } catch {
    /* tenta de novo */
  } finally {
    ticking = false;
  }
}
setInterval(tick, 400);
setInterval(() => {
  for (const s of streams) s.res.write(`: ping ${Date.now()}\n\n`);
}, 15_000);
setInterval(() => store?.trimChanges().catch(() => undefined), 3600_000);

function push(s, ch) {
  s.after = ch.version;
  s.res.write(`data: ${JSON.stringify({ version: ch.version, topics: ch.topics, now: Date.now() })}\n\n`);
}

// ---------------------------------------------------------------- arquivos grandes

const CHUNK = 4_000_000;
const BIG_TYPES = { "video/mp4": 50 * 1024 * 1024, "video/webm": 50 * 1024 * 1024, "image/jpeg": 10 * 1024 * 1024, "image/png": 10 * 1024 * 1024, "image/webp": 10 * 1024 * 1024, "image/gif": 10 * 1024 * 1024 };

/** Manda um arquivo em pedaços, com suporte a Range (o vídeo pula e repete sem baixar tudo de novo). */
async function sendChunked(req, res, id, f) {
  let start = 0;
  let end = f.size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else start = Math.max(0, f.size - Number(range[2]));
    if (start > end || start >= f.size) {
      res.writeHead(416, { "content-range": `bytes */${f.size}` });
      return res.end();
    }
  }
  res.writeHead(range ? 206 : 200, {
    "content-type": f.mime,
    "content-length": end - start + 1,
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    ...(range ? { "content-range": `bytes ${start}-${end}/${f.size}` } : {}),
  });
  if (req.method === "HEAD") return res.end();
  for (let n = Math.floor(start / CHUNK); n <= Math.floor(end / CHUNK); n++) {
    const body = await store.getChunk(id, n);
    if (!body) break;
    const from = n === Math.floor(start / CHUNK) ? start - n * CHUNK : 0;
    const to = n === Math.floor(end / CHUNK) ? end - n * CHUNK + 1 : body.length;
    if (!res.write(body.subarray(from, to))) await new Promise((r) => res.once("drain", r));
  }
  res.end();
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
      const raw = await readBody(req, 2_000_000);
      const args = raw.length ? JSON.parse(raw.toString("utf8")) : {};
      const result = await fn(ctx, args);
      send(res, 200, { result, now: Date.now() });
      // Avisa na hora os aparelhos ligados neste processo (o controle remoto fica mais rápido).
      tick();
      return;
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

    if (req.method === "POST" && path === "/files/big") {
      const ctx = await context(req);
      if (!ctx.device) return send(res, 401, { error: "Aparelho não identificado." });
      const { mime, size } = JSON.parse((await readBody(req, 2000)).toString("utf8") || "{}");
      const max = BIG_TYPES[mime];
      if (!max) return send(res, 400, { error: "Só vídeo MP4/WebM ou imagem JPG, PNG, WebP e GIF." });
      if (!(Number.isInteger(size) && size > 0)) return send(res, 400, { error: "Arquivo vazio." });
      if (size > max) return send(res, 413, { error: `Arquivo grande demais (até ${max / 1024 / 1024} MB).` });
      const id = newId();
      await store.startBigFile({ id, device: ctx.device.id, mime, size, chunks: Math.ceil(size / CHUNK), created: Date.now() });
      return send(res, 200, { result: { id, chunk: CHUNK, url: `/api/files/${id}` }, now: Date.now() });
    }

    const big = /^\/files\/big\/([a-z0-9]{15})\/(\d{1,3})$/.exec(path);
    if (req.method === "PUT" && big) {
      const ctx = await context(req);
      const f = await store.getFile(big[1]);
      if (!f || !f.chunks || !ctx.device || f.device !== ctx.device.id) return send(res, 404, { error: "Arquivo não encontrado." });
      const n = Number(big[2]);
      const want = n === f.chunks - 1 ? f.size - n * CHUNK : CHUNK;
      if (n >= f.chunks) return send(res, 400, { error: "Pedaço inválido." });
      const body = await readBody(req, CHUNK);
      if (body.length !== want) return send(res, 400, { error: "Pedaço com tamanho errado." });
      await store.putChunk(big[1], n, body);
      return send(res, 200, { result: true, now: Date.now() });
    }

    if (req.method === "GET" && path.startsWith("/files/")) {
      const f = await store.getFile(path.slice(7));
      if (!f) return send(res, 404, { error: "Não encontrado." });
      if (!f.chunks) {
        res.writeHead(200, { "content-type": f.mime, "cache-control": "public, max-age=31536000, immutable" });
        return res.end(f.body);
      }
      return sendChunked(req, res, path.slice(7), f);
    }

    if (path.startsWith("/canva/") && (await canva(req, res, path, url))) return;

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
