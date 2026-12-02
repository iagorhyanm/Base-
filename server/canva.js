/**
 * INTEGRAÇÃO COM O CANVA (Canva Connect API) — importa um design pelo link.
 *
 * O professor conecta a conta do Canva uma vez (OAuth com PKCE). O token fica só
 * aqui no servidor (coleção canva_tokens, que nenhuma operação do app lê).
 * Para importar: pega o designId do link, cria um export em PNG (uma imagem por
 * página), espera o job terminar, baixa as páginas e cria a apresentação.
 *
 * Variáveis (sem elas a integração fica desligada):
 *   CANVA_CLIENT_ID, CANVA_CLIENT_SECRET
 *   CANVA_REDIRECT_URI  ex.: https://api-base.bylab21.com/api/canva/callback
 *   APP_URL             ex.: https://base.bylab21.com (para voltar ao app)
 */
import { createHash, randomBytes } from "node:crypto";
import { ApiError, newId } from "../shared/core.js";

// CANVA_API_URL só serve para testar com um Canva de mentira (em vez de api.canva.com).
const AUTH_URL = "https://www.canva.com/api/oauth/authorize";
const API_DEFAULT = "https://api.canva.com/rest/v1";
const SCOPES = "design:meta:read design:content:read";
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function createCanva({ store, core, env, readBody, send }) {
  const id = env.CANVA_CLIENT_ID;
  const secret = env.CANVA_CLIENT_SECRET;
  const redirect = env.CANVA_REDIRECT_URI;
  const appUrl = (env.APP_URL || "https://base.bylab21.com").replace(/\/$/, "");
  const enabled = !!(id && secret && redirect);
  const API = (env.CANVA_API_URL || API_DEFAULT).replace(/\/$/, "");
  // Jobs em andamento neste processo: evita baixar as páginas duas vezes.
  const jobs = new Map();

  const fail = (status, msg) => {
    throw new ApiError(status, msg);
  };
  async function needTelao(req) {
    const ctx = await core.context(req.headers["x-device-id"], req.headers["x-device-key"]);
    if (!ctx.device) fail(401, "Entre na sua conta.");
    if (!ctx.perms.has("telao")) fail(403, "Você não tem permissão para isso.");
    return ctx;
  }

  async function tokenRequest(params) {
    const res = await fetch(`${API}/oauth/token`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(params).toString(),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) fail(502, "O Canva recusou o login. Conecte de novo.");
    return json;
  }

  async function saveToken(device, t) {
    const data = { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + (Number(t.expires_in) || 3600) * 1000 };
    const [old] = await store.findDocs("canva_tokens", { device });
    if (old) await store.updateDoc(old.id, data, Date.now());
    else await store.insertDoc({ id: newId(), col: "canva_tokens", device, ref: "", uniq: `canva_tokens:${device}`, data, created: Date.now(), updated: Date.now() });
  }

  /** Token de acesso válido da conta (renova sozinho quando vence). */
  async function accessToken(device) {
    const [t] = await store.findDocs("canva_tokens", { device });
    if (!t) fail(409, "Conecte sua conta do Canva primeiro.");
    if (t.data.expires > Date.now() + 60_000) return t.data.access;
    const fresh = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.data.refresh });
    await saveToken(device, fresh);
    return fresh.access_token;
  }

  async function canvaApi(device, path, init = {}) {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${await accessToken(device)}`, "content-type": "application/json", ...(init.headers ?? {}) },
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 429) fail(429, "O Canva pediu para esperar um pouco. Tente de novo em 1 minuto.");
    if (res.status === 401) fail(409, "A conexão com o Canva venceu. Conecte de novo.");
    if (res.status === 403 || res.status === 404) fail(404, "Não achei esse design. Confira o link e se ele é da sua conta do Canva.");
    if (!res.ok) fail(502, json.message || "O Canva não respondeu. Tente de novo.");
    return json;
  }

  /** Baixa as páginas exportadas, guarda as imagens e cria a apresentação. */
  async function finish(job, ctx, urls, title) {
    job.pages = urls.length;
    const slides = [];
    for (const u of urls.slice(0, 200)) {
      const res = await fetch(u);
      if (!res.ok) fail(502, "Não deu para baixar uma página do Canva.");
      const body = Buffer.from(await res.arrayBuffer());
      const fid = newId();
      await store.putFile({ id: fid, device: ctx.device.id, mime: res.headers.get("content-type")?.startsWith("image/jpeg") ? "image/jpeg" : "image/png", body, created: Date.now() });
      slides.push(`/api/files/${fid}`);
      job.done = slides.length;
    }
    const r = await core.ops.presentationSave(ctx, { title, source: "canva", slides });
    job.id = r.id;
    job.status = "success";
  }

  /** Responde às rotas /canva/*. Devolve false se a rota não é daqui. */
  return async function handle(req, res, path, url) {
    if (!path.startsWith("/canva/")) return false;
    const route = path.slice(7);

    if (route === "status" && req.method === "GET") {
      if (!enabled) return send(res, 200, { result: { enabled: false, connected: false } }), true;
      const ctx = await needTelao(req);
      const [t] = await store.findDocs("canva_tokens", { device: ctx.device.id });
      return send(res, 200, { result: { enabled: true, connected: !!t } }), true;
    }
    if (!enabled) fail(404, "A integração com o Canva não está configurada no servidor.");

    if (route === "connect" && req.method === "POST") {
      const ctx = await needTelao(req);
      const verifier = b64url(randomBytes(48));
      const state = b64url(randomBytes(24));
      await store.insertDoc({ id: newId(), col: "canva_oauth", device: ctx.device.id, ref: "", uniq: `canva_oauth:${state}`, data: { verifier }, created: Date.now(), updated: Date.now() });
      const q = new URLSearchParams({
        code_challenge: b64url(createHash("sha256").update(verifier).digest()),
        code_challenge_method: "s256",
        scope: SCOPES,
        response_type: "code",
        client_id: id,
        state,
        redirect_uri: redirect,
      });
      return send(res, 200, { result: { url: `${AUTH_URL}?${q}` } }), true;
    }

    if (route === "callback" && req.method === "GET") {
      const back = (ok) => res.writeHead(302, { location: `${appUrl}/slides?canva=${ok ? "ok" : "erro"}` }).end();
      try {
        const state = url.searchParams.get("state") ?? "";
        const code = url.searchParams.get("code") ?? "";
        const [o] = state ? await store.findDocs("canva_oauth", { uniqPrefix: `canva_oauth:${state}` }) : [];
        if (!o || !code || Date.now() - o.created > 15 * 60_000) return back(false), true;
        await store.deleteDoc(o.id);
        const t = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: o.data.verifier, redirect_uri: redirect });
        await saveToken(o.device, t);
        return back(true), true;
      } catch (e) {
        console.error("canva callback:", e.message);
        return back(false), true;
      }
    }

    if (route === "import" && req.method === "POST") {
      const ctx = await needTelao(req);
      const { link } = JSON.parse((await readBody(req, 10_000)).toString("utf8") || "{}");
      const m = /canva\.com\/design\/([A-Za-z0-9_-]+)/.exec(String(link ?? ""));
      if (!m) fail(400, "Cole o link de um design do Canva (canva.com/design/...).");
      const r = await canvaApi(ctx.device.id, "/exports", { method: "POST", body: JSON.stringify({ design_id: m[1], format: { type: "png", width: 1920 } }) });
      const jobId = r.job?.id ?? fail(502, "O Canva não começou a exportação.");
      jobs.set(jobId, { designId: m[1], device: ctx.device.id, status: "in_progress", done: 0, pages: 0 });
      return send(res, 200, { result: { jobId } }), true;
    }

    if (route === "job" && req.method === "POST") {
      const ctx = await needTelao(req);
      const { jobId, title } = JSON.parse((await readBody(req, 10_000)).toString("utf8") || "{}");
      const job = jobs.get(String(jobId)) ?? { device: ctx.device.id, status: "in_progress", done: 0, pages: 0 };
      jobs.set(String(jobId), job);
      if (job.device !== ctx.device.id) fail(403, "Essa importação é de outra pessoa.");
      if (job.error) fail(502, job.error);
      if (job.status === "success" || job.status === "downloading") {
        return send(res, 200, { result: { status: job.status, pages: job.pages, done: job.done, id: job.id } }), true;
      }
      const r = await canvaApi(ctx.device.id, `/exports/${encodeURIComponent(String(jobId))}`);
      const st = r.job?.status;
      if (st === "failed") fail(502, r.job?.error?.message || "O Canva não conseguiu exportar esse design.");
      if (st !== "success") return send(res, 200, { result: { status: "in_progress" } }), true;
      // Nome da apresentação: o que o professor digitou ou o título do design no Canva.
      let name = String(title ?? "").trim();
      if (!name && job.designId) name = (await canvaApi(ctx.device.id, `/designs/${job.designId}`).catch(() => ({})))?.design?.title ?? "";
      job.status = "downloading";
      finish(job, ctx, r.job.urls ?? [], name || "Design do Canva").catch((e) => {
        job.error = e.message || "Não deu para importar.";
      });
      setTimeout(() => jobs.delete(String(jobId)), 30 * 60_000);
      return send(res, 200, { result: { status: "downloading", pages: (r.job.urls ?? []).length, done: 0 } }), true;
    }

    fail(404, "Rota desconhecida.");
  };
}
