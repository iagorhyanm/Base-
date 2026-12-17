/**
 * NÚCLEO DO SERVIDOR DA BASE
 *
 * Toda a regra de negócio fica aqui: quem pode ler e gravar o quê, o sorteio do
 * Envelope de oração e a pontuação do Base Root. O mesmo código roda:
 *   - no servidor Node da Hostinger (server/index.js), gravando no MySQL;
 *   - no navegador, no modo demo (sem servidor), gravando no localStorage.
 *
 * Os dados ficam em "documentos" (doc): { id, col, device, ref, uniq, data, created, updated }.
 *   col    = coleção (posts, amens, live_moments...)
 *   device = aparelho que criou
 *   ref    = a quem o doc se liga (post, momento, jogo...)
 *   uniq   = chave única opcional (ex.: um amém por aparelho em cada post)
 */
import { forcaSenha } from "./senha.js";
import { parseCommand as parseLyricsCommand, canRun as canRunLyrics, songSchema, orderSchema } from "./lyrics.js";

export const MAX_ROOT_PLAYERS = 200;
const ROOT_POINTS = { normal: 1000, dobro: 2000, sem: 0 };
const ANSWER_GRACE_MS = 600; // tolerância de rede para a resposta que chega no último instante

/** @typedef {{ id: string, col: string, device: string, ref: string, uniq: string|null, data: any, created: number, updated: number }} Doc */

/**
 * Permissões que uma tag pode dar. A Diretoria tem todas, mais "limpeza"
 * (apagar dados de teste), que não pode ser dada a outras tags.
 */
export const PERMS = {
  aoVivo: "Lançar momentos ao vivo (enquete, quiz, pergunta e aviso)",
  envelope: "Conduzir o Envelope de oração",
  root: "Criar quizzes e conduzir o Base Root",
  notificar: "Enviar notificações para a Base",
  grupos: "Criar grupos de conversa e adicionar membros",
  checkin: "Criar QR Codes de check-in e ver quem chegou",
  membros: "Ver o painel de membros",
  tags: "Dar tags aos membros e editar as tags",
  moderar: "Apagar publicações e comentários de qualquer pessoa",
  telao: "Controlar o telão pelo celular (slides, Base Root, enquete, envelope e check-in) e enviar apresentações",
};
export const ALL_PERMS = [...Object.keys(PERMS), "limpeza"];

/** Cargos: vêm das tags de sistema (Diretoria, Coordenador, Professor). Sem nenhuma delas = jovem. */
export const CARGOS = ["diretor", "coordenador", "professor", "jovem"];
const CARGO_TAG = { diretor: "diretoria", coordenador: "coordenador", professor: "professor" };
const DEFAULT_TAGS = [
  { key: "diretoria", name: "Diretoria", color: "#C8F169", perms: ALL_PERMS, system: true, sort: 1 },
  { key: "coordenador", name: "Coordenador", color: "#6CC4E8", perms: ["aoVivo", "envelope", "root", "grupos", "checkin", "telao", "moderar", "notificar", "membros"], system: false, sort: 2 },
  { key: "professor", name: "Professor", color: "#F08A5D", perms: ["root", "grupos", "checkin", "telao", "moderar"], system: false, sort: 3 },
];

/** Só os dígitos do telefone, sem o 55 do Brasil na frente. */
export const normPhone = (p) => String(p ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
export const pgKey = (name) => String(name ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Coleções que as contas acessam pelas operações genéricas (list/create/update/remove). */
const COLS = {
  posts: { read: "all", create: "any", edit: "owner" },
  amens: { read: "all", create: "any", edit: "owner", uniq: true },
  comments: { read: "all", create: "any", edit: "owner" },
  saves: { read: "own", create: "any", edit: "owner", uniq: true },
  post_votes: { read: "all", create: "any", edit: "none", uniq: true },
  events: { read: "all", create: "perm:limpeza", edit: "perm:limpeza" },
  event_going: { read: "all", create: "any", edit: "owner", uniq: true },
  answers: { read: "answers", create: "any", edit: "owner", uniq: true },
  prayers: { read: "all", create: "any", edit: "owner", anonymous: true },
  prayer_praying: { read: "all", create: "any", edit: "owner", uniq: true },
  stories: { read: "all", create: "perm:limpeza", edit: "perm:limpeza" },
  notifications: { read: "notifications", create: "any", edit: "none" },
  live_responses: { read: "all", create: "any", edit: "none", uniq: true },
  root_quizzes: { read: "all", create: "perm:root", edit: "perm:root" },
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new ApiError(status, message);
};

export const newId = () => {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 15; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
};

/** Embaralha (Fisher-Yates). */
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Sorteio sem ninguém tirar o próprio pedido (derangement).
 * Recebe os pedidos [{ id, author }] e devolve [{ receiver, letter }].
 * Com 2 pessoas é a troca simples; com 1 não há sorteio possível.
 */
export function derange(letters) {
  if (letters.length < 2) return [];
  for (let tries = 0; tries < 200; tries++) {
    const order = shuffle(letters);
    if (order.every((l, i) => l.author !== letters[i].author)) {
      return letters.map((l, i) => ({ receiver: l.author, letter: order[i] }));
    }
  }
  // Garantia: rotação simples também é um derangement.
  return letters.map((l, i) => ({ receiver: l.author, letter: letters[(i + 1) % letters.length] }));
}

/** Pontuação do Base Root (servidor). */
export function scoreAnswer({ correct, elapsedMs, timeLimitS, pointsMode, prevStreak }) {
  if (!correct) return { points: 0, streak: 0, bonus: 0 };
  const base = ROOT_POINTS[pointsMode] ?? 1000;
  const limit = timeLimitS * 1000;
  const ratio = Math.min(1, Math.max(0, elapsedMs / limit));
  const streak = prevStreak + 1;
  const timePoints = Math.round(base * (1 - ratio / 2));
  const bonus = base === 0 || streak < 2 ? 0 : Math.min(100 * (streak - 1), 500);
  return { points: timePoints + bonus, streak, bonus };
}

const clip = (v, n) => String(v ?? "").slice(0, n);

/**
 * Cria o núcleo sobre um "store" (MySQL ou localStorage).
 * @param {any} store
 * @param {{
 *   now?: () => number,
 *   sha256: (s: string) => Promise<string>,
 *   hashPassword: (pw: string) => Promise<string>,
 *   verifyPassword: (pw: string, stored: string) => Promise<boolean>,
 *   directorPhones?: string[],
 *   firstIsDirector?: boolean,
 *   vapidPublicKey?: string,
 *   onNotification?: (doc: any) => void,
 * }} opts
 */
export function createCore(store, opts) {
  const now = opts.now ?? (() => Date.now());
  const directorPhones = (opts.directorPhones ?? []).map(normPhone).filter(Boolean);

  // ------------------------------------------------------------------ apoio
  const needDevice = (ctx) => ctx.device || fail(401, "Entre na sua conta.");
  const can = (ctx, perm) => !!ctx.perms?.has(perm);
  const needPerm = (ctx, ...perms) => perms.some((p) => can(ctx, p)) || fail(403, "Você não tem permissão para isso.");
  const needRule = (ctx, rule) => {
    if (rule?.startsWith("perm:")) return needPerm(ctx, rule.slice(5));
    if (rule !== "any") fail(403, "Não permitido.");
  };

  // Tags (com cache curto: são consultadas a cada pedido).
  let tagCache = null;
  async function allTags() {
    if (tagCache && tagCache.at > now() - 5000) return tagCache.list;
    const list = (await store.findDocs("tags", {})).sort((a, b) => (a.data.sort ?? 99) - (b.data.sort ?? 99));
    tagCache = { at: now(), list };
    return list;
  }
  async function permsOf(account) {
    const tags = await allTags();
    const mine = new Set(account.profile?.tags ?? []);
    const perms = new Set();
    for (const t of tags) {
      if (!mine.has(t.id)) continue;
      // A Diretoria sempre tem todas as permissões, inclusive as que surgirem depois.
      (t.data.key === "diretoria" ? ALL_PERMS : t.data.perms ?? []).forEach((p) => perms.add(p));
    }
    return perms;
  }

  // ------------------------------------------------------------------ pontos (livro único)

  /** Lança pontos no livro. Com `uniq`, o mesmo lançamento não entra duas vezes. */
  async function addPoints(device, source, refId, points, label, uniq = null) {
    if (!points) return null;
    try {
      return await insert("points_ledger", device, clip(refId, 60), { source, points: Math.round(points), label: clip(label, 80) }, uniq);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) return null; // já lançado
      throw e;
    }
  }

  /** Início do trimestre (jan, abr, jul, out) no horário de Brasília. */
  function quarterStart(t) {
    const d = new Date(t - 3 * 3600_000);
    const q = new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1));
    return q.getTime() + 3 * 3600_000;
  }
  // ------------------------------------------------------------------ check-in: assinatura e local

  const CHECKIN_WINDOW = 30_000;
  /** Assinatura do QR (HMAC com o segredo que só o servidor conhece). */
  const sign = async (codeId, win) => (await opts.hmac(`${codeId}:${win}`)).slice(0, 16);
  function codeStatus(c) {
    const t = now();
    if (c.data.draft) return "rascunho";
    if (t < c.data.startsAt) return "agendado";
    if (t <= c.data.endsAt) return "no_ar";
    return "encerrado";
  }
  /** Distância em metros entre dois pontos (fórmula de haversine). */
  function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const rad = (x) => (x * Math.PI) / 180;
    const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  const canEditGroup = (ctx, g) => !!ctx.device && (g.data.createdBy === ctx.device.id || can(ctx, "limpeza"));
  const diretoriaTag = async () => (await allTags()).find((t) => t.data.key === "diretoria");

  /** Dá a tag Diretoria ao telefone configurado (ou à primeira conta, no modo demo). */
  async function applyDirector(acc) {
    const dir = await diretoriaTag();
    if (!dir) return acc;
    const tags = acc.profile.tags ?? [];
    let isDirector = directorPhones.includes(normPhone(acc.profile.phone));
    if (!isDirector && opts.firstIsDirector) {
      const all = await store.listDevices();
      isDirector = !all.some((a) => a.id !== acc.id && (a.profile?.tags ?? []).includes(dir.id));
    }
    if (isDirector && !tags.includes(dir.id)) {
      acc = { ...acc, profile: { ...acc.profile, tags: [...tags, dir.id] } };
      await store.putDevice(acc);
    }
    return acc;
  }

  /** Descobre a conta e as permissões a partir do cabeçalho do aparelho. */
  async function context(accountId, token) {
    const ctx = { device: null, perms: new Set() };
    if (!accountId || !token) return ctx;
    const session = await store.getSession(await opts.sha256(String(token)));
    if (!session || session.account !== accountId) return ctx;
    const acc = await store.getDevice(accountId);
    if (!acc) return ctx;
    ctx.device = acc;
    ctx.perms = await permsOf(acc);
    return ctx;
  }

  async function newSession(acc) {
    const token = crypto.randomUUID() + crypto.randomUUID();
    await store.putSession({ hash: await opts.sha256(token), account: acc.id, created: now() });
    return token;
  }

  async function insert(col, device, ref, data, uniq = null) {
    const t = now();
    const doc = { id: newId(), col, device, ref: ref ?? "", uniq, data, created: t, updated: t };
    try {
      await store.insertDoc(doc);
    } catch (e) {
      if (e && e.code === "DUP") fail(409, "Já registrado.");
      throw e;
    }
    await store.addChange([col]);
    if (col === "notifications") {
      try {
        opts.onNotification?.(doc);
      } catch {
        /* o push é um extra: não atrapalha a gravação */
      }
    }
    return doc;
  }

  async function patch(doc, data) {
    const merged = { ...doc.data, ...data };
    const t = now();
    await store.updateDoc(doc.id, merged, t);
    await store.addChange([doc.col]);
    return { ...doc, data: merged, updated: t };
  }

  /** O que o aparelho pode ver de um doc. */
  function view(doc, ctx) {
    const out = { id: doc.id, ref: doc.ref, data: doc.data, created: doc.created, updated: doc.updated, mine: doc.device === ctx.device?.id };
    if (doc.col === "prayers" && doc.data?.anonymous) return out; // anônimo: sem aparelho
    return { ...out, device: doc.device };
  }

  function canRead(col, doc, ctx) {
    const rule = COLS[col]?.read;
    const me = ctx.device?.id;
    if (rule === "all") return true;
    if (rule === "own") return doc.device === me;
    if (rule === "answers") return doc.device === me || !!doc.data?.shared;
    if (rule === "notifications") return doc.ref === "" || doc.ref === me;
    return false;
  }

  async function list(ctx, col, query = {}) {
    if (!COLS[col]) fail(404, "Coleção desconhecida.");
    const docs = await store.findDocs(col, query);
    return docs.filter((d) => canRead(col, d, ctx)).map((d) => view(d, ctx));
  }

  // ------------------------------------------------------------------ aparelhos

  function publicDevice(d) {
    return { id: d.id, nickname: d.nickname, profile: d.profile ?? {}, created: d.created };
  }
  /** Cargo da conta pelas tags: diretor > coordenador > professor > jovem. */
  function cargoOf(acc, tags) {
    const mine = new Set(acc.profile?.tags ?? []);
    for (const c of ["diretor", "coordenador", "professor"]) {
      if (tags.some((t) => t.data.key === CARGO_TAG[c] && mine.has(t.id))) return c;
    }
    return "jovem";
  }
  async function publicMe(acc) {
    const perms = [...(await permsOf(acc))];
    const all = await allTags();
    const tags = all.filter((t) => (acc.profile?.tags ?? []).includes(t.id)).map((t) => ({ id: t.id, name: t.data.name, color: t.data.color }));
    return { ...publicDevice(acc), email: acc.email ?? null, perms, tags, cargo: cargoOf(acc, all) };
  }

  const ops = {
    /** Cria a conta: nome, e-mail, senha, telefone, cidade, bairro e se é adventista ou visita. */
    async signup(ctx, { name, email, password, phone, city, bairro, religion }) {
      const n = clip(name, 60).trim();
      const e = clip(email, 190).trim().toLowerCase();
      if (n.length < 2) fail(400, "Escreva seu nome.");
      if (!isEmail(e)) fail(400, "E-mail inválido.");
      if (forcaSenha(password).nivel !== "forte") fail(400, "Senha fraca: use 15 ou mais caracteres (tipo 3 palavras) e evite senhas comuns.");
      if (normPhone(phone).length < 10) fail(400, "Telefone inválido. Use DDD + número.");
      if (!clip(city, 60).trim()) fail(400, "Escreva sua cidade.");
      if (!clip(bairro, 60).trim()) fail(400, "Escreva seu bairro.");
      if (!["adventista", "visita"].includes(religion)) fail(400, "Diga se você é adventista ou visita.");
      if (await store.getDeviceByEmail(e)) fail(409, "Já existe uma conta com esse e-mail. Entre com ela.");
      const t = now();
      const colors = ["#C8F169", "#9FD4B0", "#E6C99A", "#F2EAD9", "#BFC9BC"];
      let acc = {
        id: crypto.randomUUID(), keyHash: "", nickname: n, email: e, passHash: await opts.hashPassword(String(password)), created: t, lastSeen: t,
        profile: {
          phone: normPhone(phone), city: clip(city, 60).trim(), bairro: clip(bairro, 60).trim(), religion,
          pg: "", bio: "Jovem da Base.", avatarColor: colors[Math.floor(Math.random() * colors.length)], tags: [],
          lessonDays: 0, studyStreak: 0, saturdays: 0, prayers: 0, points: 0, invites: 0,
          verseMemorized: false, rootPodiums: 0, studyDone: [], storiesSeen: [], readNotifs: [],
        },
      };
      await store.putDevice(acc);
      acc = await applyDirector(acc);
      return { token: await newSession(acc), me: await publicMe(acc) };
    },

    /** Entra com e-mail e senha (em qualquer aparelho). */
    async login(ctx, { email, password }) {
      const acc = await store.getDeviceByEmail(clip(email, 190).trim().toLowerCase());
      if (!acc || !acc.passHash || !(await opts.verifyPassword(String(password ?? ""), acc.passHash))) fail(401, "E-mail ou senha errados.");
      const a2 = await applyDirector(acc);
      return { token: await newSession(a2), me: await publicMe(a2) };
    },

    async logout(ctx, { token }) {
      if (token) await store.deleteSession(await opts.sha256(String(token)));
      return true;
    },

    async me(ctx) {
      const d = needDevice(ctx);
      return publicMe(await applyDirector(d));
    },

    /** Atualiza o perfil. `set` troca campos; `inc` soma números. */
    async patchMe(ctx, { nickname, set = {}, inc = {} }) {
      const d = needDevice(ctx);
      const allowed = ["pg", "bio", "avatarColor", "avatarUrl", "coverUrl", "lastCheckin", "verseMemorized", "studyDone", "storiesSeen", "readNotifs", "myStory", "lessonDays", "studyStreak", "prayers", "city", "bairro", "religion", "installed", "phone"];
      const counters = ["lessonDays", "studyStreak", "saturdays", "prayers", "points", "invites"];
      const profile = { ...d.profile };
      for (const [k, v] of Object.entries(set)) if (allowed.includes(k)) profile[k] = typeof v === "string" ? clip(v, 300) : v;
      if (set.phone !== undefined) profile.phone = normPhone(set.phone);
      if (set.religion !== undefined && !["adventista", "visita"].includes(set.religion)) profile.religion = d.profile.religion;
      for (const [k, v] of Object.entries(inc)) if (counters.includes(k) && Number.isFinite(v) && Math.abs(v) <= 10) profile[k] = Math.max(0, (profile[k] ?? 0) + v);
      const next = { ...d, profile, nickname: nickname !== undefined ? clip(nickname, 60).trim() || d.nickname : d.nickname };
      await store.putDevice(next);
      ctx.device = next;
      // Lição completa (os 6 dias da semana): +30 pontos, uma vez por lição.
      if (Array.isArray(set.studyDone)) {
        const byLesson = new Map();
        for (const k of set.studyDone) {
          const [lesson, day] = String(k).split(":");
          if (lesson && day) byLesson.set(lesson, new Set([...(byLesson.get(lesson) ?? []), day]));
        }
        for (const [lesson, days] of byLesson) {
          if (days.size >= 6) await addPoints(d.id, "licao", lesson, 30, `Lição ${lesson}: semana completa`, `pts:licao:${lesson}:${d.id}`);
        }
      }
      return publicMe(await applyDirector(next));
    },

    async heartbeat(ctx) {
      const d = needDevice(ctx);
      await store.touchDevice(d.id, now());
      return true;
    },

    /** Contadores: jovens no app (último minuto), membros do PG e orações da semana. */
    async counters(ctx, { pg }) {
      const t = now();
      const [online, members, praying] = await Promise.all([
        store.countDevices({ seenSince: t - 70_000 }),
        pg ? store.countDevices({ pg }) : 0,
        store.countDocs("prayer_praying", { since: t - 7 * 86400_000 }),
      ]);
      return { online, members, prayersWeek: praying };
    },

    async names(ctx, { ids }) {
      const out = {};
      for (const id of (ids ?? []).slice(0, 300)) {
        const d = await store.getDevice(id);
        if (d) out[id] = { nickname: d.nickname, pg: d.profile?.pg ?? "", avatarColor: d.profile?.avatarColor, avatarUrl: d.profile?.avatarUrl };
      }
      return out;
    },

    /** Perfil público de uma pessoa: foto, capa, bio, PG, tags e conquistas. Sem e-mail, telefone ou endereço. */
    async profile(ctx, { id }) {
      needDevice(ctx);
      const d = (await store.getDevice(String(id ?? ""))) ?? fail(404, "Perfil não encontrado.");
      const p = d.profile ?? {};
      const tags = (await allTags()).filter((t) => (p.tags ?? []).includes(t.id)).map((t) => ({ id: t.id, name: t.data.name, color: t.data.color }));
      return {
        id: d.id, nickname: d.nickname, pg: p.pg ?? "", bio: p.bio ?? "", avatarColor: p.avatarColor || "#C8F169",
        avatarUrl: p.avatarUrl, coverUrl: p.coverUrl, created: d.created, tags,
        stats: {
          lessonDays: p.lessonDays ?? 0, saturdays: p.saturdays ?? 0, prayers: p.prayers ?? 0, invites: p.invites ?? 0,
          verseMemorized: !!p.verseMemorized, quarterComplete: (p.lessonDays ?? 0) >= 13 * 6, rootPodiums: p.rootPodiums ?? 0, points: p.points ?? 0,
        },
      };
    },

    // ---------------------------------------------------------------- genéricas

    async list(ctx, { col, ref, refs, mine, limit, order }) {
      needDevice(ctx);
      return list(ctx, col, { ref, refs, device: mine ? ctx.device.id : undefined, limit: Math.min(limit ?? 500, 500), order });
    },

    async create(ctx, { col, ref = "", data = {} }) {
      const d = needDevice(ctx);
      const rule = COLS[col] ?? fail(404, "Coleção desconhecida.");
      needRule(ctx, rule.create);
      if (JSON.stringify(data).length > 20_000) fail(413, "Conteúdo grande demais.");
      const uniq = rule.uniq ? `${col}:${ref}:${d.id}` : null;
      const doc = await insert(col, d.id, clip(ref, 60), data, uniq);
      if (col === "live_responses") await afterLiveResponse(ctx, doc);
      return view(doc, ctx);
    },

    async update(ctx, { col, id, data = {} }) {
      const d = needDevice(ctx);
      const rule = COLS[col] ?? fail(404, "Coleção desconhecida.");
      const doc = (await store.getDoc(id)) ?? fail(404, "Não encontrado.");
      if (doc.col !== col) fail(404, "Não encontrado.");
      if (rule.edit?.startsWith("perm:")) needRule(ctx, rule.edit);
      else if (rule.edit === "owner") doc.device === d.id || fail(403, "Não é seu.");
      else fail(403, "Não permitido.");
      return view(await patch(doc, data), ctx);
    },

    async remove(ctx, { col, id }) {
      const d = needDevice(ctx);
      const rule = COLS[col] ?? fail(404, "Coleção desconhecida.");
      const doc = await store.getDoc(id);
      if (!doc || doc.col !== col) return true;
      // Publicações e comentários: quem postou ou quem tem a permissão de moderar.
      const moderavel = (col === "posts" || col === "comments") && can(ctx, "moderar");
      if (rule.edit?.startsWith("perm:")) needRule(ctx, rule.edit);
      else if (rule.edit === "owner") doc.device === d.id || moderavel || fail(403, "Não é seu.");
      else fail(403, "Não permitido.");
      await store.deleteDoc(id);
      const changed = [col];
      if (col === "posts") {
        // Leva junto os améns, comentários, votos e salvos do post.
        for (const c of ["amens", "comments", "post_votes", "saves"]) {
          for (const x of await store.findDocs(c, { ref: id })) await store.deleteDoc(x.id);
          changed.push(c);
        }
      }
      await store.addChange(changed);
      return true;
    },

    // ---------------------------------------------------------------- grupos (uma chamada por tela)

    async feed(ctx) {
      needDevice(ctx);
      const posts = await list(ctx, "posts", { limit: 100, order: "desc" });
      const refs = posts.map((p) => p.id);
      const [amens, comments, votes, saves] = await Promise.all([
        list(ctx, "amens", { refs }), list(ctx, "comments", { refs }), list(ctx, "post_votes", { refs }),
        list(ctx, "saves", { refs, device: ctx.device.id }),
      ]);
      const stories = (await list(ctx, "stories", {})).sort((a, b) => (a.data.sort ?? 0) - (b.data.sort ?? 0));
      return { posts, amens, comments, votes, saves, stories };
    },

    async agenda(ctx) {
      needDevice(ctx);
      const events = await list(ctx, "events", {});
      return { events, going: await list(ctx, "event_going", { refs: events.map((e) => e.id) }) };
    },

    async prayers(ctx) {
      needDevice(ctx);
      const prayers = await list(ctx, "prayers", { limit: 100, order: "desc" });
      const [praying, draws] = await Promise.all([list(ctx, "prayer_praying", { refs: prayers.map((p) => p.id) }), myDraws(ctx)]);
      return { prayers, praying, draws };
    },

    // ---------------------------------------------------------------- grupos de conversa

    /** Grupos de que a conta faz parte. */
    async groupsMine(ctx) {
      const d = needDevice(ctx);
      const groups = (await store.findDocs("groups", {})).filter((g) => (g.data.members ?? []).includes(d.id));
      const out = [];
      for (const g of groups) {
        const [last] = await store.findDocs("group_messages", { ref: g.id, limit: 1, order: "desc" });
        out.push({
          id: g.id, name: g.data.name, members: g.data.members.length, createdBy: g.data.createdBy, canEdit: canEditGroup(ctx, g),
          last: last ? { name: last.data.name, text: last.data.text, created: last.created } : null, created: g.created,
        });
      }
      return out.sort((a, b) => (b.last?.created ?? b.created) - (a.last?.created ?? a.created));
    },

    /** Um grupo com as mensagens e os membros (só para quem é do grupo). */
    async group(ctx, { id }) {
      const d = needDevice(ctx);
      const g = await store.getDoc(id);
      if (!g || g.col !== "groups" || !(g.data.members ?? []).includes(d.id)) fail(404, "Grupo não encontrado.");
      const msgs = await store.findDocs("group_messages", { ref: g.id, limit: 200, order: "desc" });
      const members = [];
      for (const mid of g.data.members) {
        const a = await store.getDevice(mid);
        if (a) members.push({ id: a.id, name: a.nickname, avatarColor: a.profile?.avatarColor, avatarUrl: a.profile?.avatarUrl });
      }
      return {
        id: g.id, name: g.data.name, createdBy: g.data.createdBy, canEdit: canEditGroup(ctx, g), members,
        messages: msgs.reverse().map((m) => ({ id: m.id, device: m.device, mine: m.device === d.id, name: m.data.name, color: m.data.color, text: m.data.text, created: m.created })),
      };
    },

    /** Cria um grupo e escolhe os membros (precisa da permissão "grupos"). */
    async groupSave(ctx, { id, name, members }) {
      const d = needDevice(ctx);
      needPerm(ctx, "grupos");
      const n = clip(name, 50).trim();
      if (!n) fail(400, "Dê um nome ao grupo.");
      const valid = new Set((await store.listDevices()).map((a) => a.id));
      const list = [...new Set([...(members ?? []).filter((m) => valid.has(m)), d.id])];
      if (id) {
        const g = await store.getDoc(id);
        if (!g || g.col !== "groups") fail(404, "Grupo não encontrado.");
        if (!canEditGroup(ctx, g)) fail(403, "Só quem criou o grupo (ou a Diretoria) pode editar.");
        const keep = [...new Set([...list.filter((m) => m !== d.id || g.data.createdBy === d.id || (g.data.members ?? []).includes(d.id)), g.data.createdBy])];
        await patch(g, { name: n, members: keep });
        return { id: g.id };
      }
      const g = await insert("groups", d.id, "", { name: n, members: list, createdBy: d.id });
      return { id: g.id };
    },

    async groupDelete(ctx, { id }) {
      needDevice(ctx);
      const g = await store.getDoc(id);
      if (!g || g.col !== "groups") return true;
      if (!canEditGroup(ctx, g)) fail(403, "Só quem criou o grupo (ou a Diretoria) pode apagar.");
      await store.deleteCol("group_messages", { onlyRef: g.id });
      await store.deleteDoc(g.id);
      await store.addChange(["groups", "group_messages"]);
      return true;
    },

    async groupSend(ctx, { id, text }) {
      const d = needDevice(ctx);
      const g = await store.getDoc(id);
      if (!g || g.col !== "groups" || !(g.data.members ?? []).includes(d.id)) fail(404, "Grupo não encontrado.");
      const t = clip(text, 1000).trim();
      if (!t) fail(400, "Escreva a mensagem.");
      await insert("group_messages", d.id, g.id, { name: d.nickname, color: d.profile?.avatarColor ?? "#9FD4B0", text: t });
      return true;
    },

    /** Lista de membros da Base para montar um grupo (nome, cidade, bairro). */
    async memberDirectory(ctx) {
      needPerm(ctx, "grupos");
      return (await store.listDevices())
        .filter((a) => a.email)
        .map((a) => ({ id: a.id, name: a.nickname, city: a.profile?.city ?? "", bairro: a.profile?.bairro ?? "", pg: a.profile?.pg ?? "", avatarColor: a.profile?.avatarColor }))
        .sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
    },

    async answers(ctx, { lesson }) {
      needDevice(ctx);
      return list(ctx, "answers", { refPrefix: `${lesson}:` });
    },

    async notifications(ctx) {
      needDevice(ctx);
      return (await list(ctx, "notifications", { limit: 80, order: "desc" })).slice(0, 50);
    },

    // ---------------------------------------------------------------- ao vivo

    /** Momento atual (o último lançado) com as respostas e o estado do envelope deste aparelho. */
    async live(ctx) {
      const recent = await store.findDocs("live_moments", { limit: 10, order: "desc" });
      const m = recent.find((x) => x.data.status === "live") ?? recent[0];
      if (!m) return { moment: null };
      const moment = { id: m.id, created: m.created, data: m.data };
      const responses = (await store.findDocs("live_responses", { ref: m.id })).map((r) => ({ device: r.device, data: r.data }));
      const out = { moment, responses };
      if (m.data.kind === "oracao") {
        const letters = await store.findDocs("prayer_letters", { ref: m.id });
        const draws = await store.findDocs("prayer_draws", { ref: m.id });
        out.prayer = {
          letters: letters.length,
          visible: letters.filter((l) => !l.data.hidden).length,
          drawn: draws.length,
          scratched: draws.filter((d) => d.data.scratchedAt).length,
          sent: !!ctx.device && letters.some((l) => l.device === ctx.device.id),
          draw: null,
          drawnAt: m.data.drawnAt ?? null,
          revealAt: m.data.revealAt ?? null,
        };
        const delivered = !m.data.revealAt || now() >= m.data.revealAt;
        const mine = ctx.device && delivered ? draws.find((d) => d.device === ctx.device.id) : null;
        if (mine) out.prayer.draw = await drawViewFull(mine, m);
        if (can(ctx, "envelope")) out.prayer.list = letters.map((l) => ({ id: l.id, text: l.data.text, hidden: !!l.data.hidden }));
      }
      return out;
    },

    async liveLaunch(ctx, { kind, question, options = [], correctIndex = 0, pinTop = true, showResults = true }) {
      const d = needDevice(ctx);
      needPerm(ctx, kind === "oracao" ? "envelope" : "aoVivo");
      if (!["enquete", "quiz", "pergunta", "aviso", "oracao"].includes(kind)) fail(400, "Tipo inválido.");
      await endLive();
      const hasOpts = kind === "enquete" || kind === "quiz";
      const data = {
        kind,
        question: clip(question, 300).trim() || (kind === "oracao" ? "Envelope de oração" : "[PERGUNTA]"),
        options: hasOpts ? options.map((o) => clip(o, 80).trim()).filter(Boolean).slice(0, 5) : [],
        correctIndex: kind === "quiz" ? correctIndex : null,
        status: "live",
        phase: kind === "oracao" ? "coleta" : null,
        pinTop: !!pinTop,
        showResults: !!showResults,
        startedAt: now(),
      };
      if (hasOpts && data.options.length < 2) fail(400, "Pelo menos 2 opções.");
      const doc = await insert("live_moments", d.id, "", data);
      const label = { enquete: "Enquete", quiz: "Quiz da lição", pergunta: "Pergunta aberta", aviso: "Aviso", oracao: "Envelope de oração" }[kind];
      await insert("notifications", d.id, "", { who: "Ao vivo na Base", text: `${label}: ${data.question}`, icon: "aovivo", color: "#D64545", href: "/" });
      return { id: doc.id };
    },

    async liveEnd(ctx, { id }) {
      needPerm(ctx, "aoVivo", "envelope");
      const m = await store.getDoc(id);
      if (m && m.col === "live_moments") await patch(m, { status: "ended", endedAt: now() });
      return true;
    },

    /** Reabre um momento salvo (ex.: o envelope no sábado seguinte). */
    async liveReopen(ctx, { id }) {
      needPerm(ctx, "aoVivo", "envelope");
      const m = (await store.getDoc(id)) ?? fail(404, "Momento não encontrado.");
      if (m.col !== "live_moments") fail(404, "Momento não encontrado.");
      await endLive(id);
      await patch(m, { status: "live", reopenedAt: now() });
      return { id: m.id };
    },

    async liveHistory(ctx) {
      needPerm(ctx, "aoVivo", "envelope");
      const list = await store.findDocs("live_moments", { limit: 30, order: "desc" });
      return list.map((m) => ({ id: m.id, created: m.created, data: m.data }));
    },

    // ---------------------------------------------------------------- envelope de oração

    async letterSend(ctx, { momentId, text, revealName = true }) {
      const d = needDevice(ctx);
      const m = await store.getDoc(momentId);
      if (!m || m.data.kind !== "oracao" || m.data.status !== "live" || m.data.phase !== "coleta") fail(409, "A coleta de pedidos está fechada.");
      const t = clip(text, 600).trim();
      if (!t) fail(400, "Escreva seu pedido primeiro");
      await insert("prayer_letters", d.id, m.id, { text: t, revealName: !!revealName, hidden: false }, `prayer_letters:${m.id}:${d.id}`);
      return true;
    },

    async letterHide(ctx, { id, hidden }) {
      needPerm(ctx, "envelope");
      const l = (await store.getDoc(id)) ?? fail(404, "Pedido não encontrado.");
      const m = await store.getDoc(l.ref);
      if (m?.data.phase !== "coleta") fail(409, "O sorteio já foi feito.");
      await patch(l, { hidden: !!hidden });
      return true;
    },

    /** Próxima fase do envelope: coleta -> sorteio -> revelacao. */
    async prayerPhase(ctx, { momentId, phase }) {
      needPerm(ctx, "envelope");
      const m = (await store.getDoc(momentId)) ?? fail(404, "Momento não encontrado.");
      if (m.data.kind !== "oracao") fail(400, "Não é um envelope.");
      if (phase === "sorteio") {
        if (m.data.phase !== "coleta") fail(409, "O sorteio já foi feito.");
        const letters = (await store.findDocs("prayer_letters", { ref: m.id })).filter((l) => !l.data.hidden);
        if (letters.length < 2) fail(409, "Precisa de pelo menos 2 pedidos para sortear.");
        const pairs = derange(letters.map((l) => ({ id: l.id, author: l.device })));
        for (const p of pairs) {
          await insert("prayer_draws", p.receiver, m.id, { letterId: p.letter.id, scratchedAt: null }, `prayer_draws:${m.id}:${p.receiver}`);
        }
        // Os celulares só recebem o pedido quando a animação do telão termina ("OLHA SEU CELULAR!").
        await patch(m, { phase: "sorteio", drawnAt: now(), revealAt: now() + DRAW_SHOW_MS });
      } else if (phase === "revelacao") {
        if (m.data.phase !== "sorteio") fail(409, "Faça o sorteio antes.");
        await patch(m, { phase: "revelacao", status: "live", revealedAt: now() });
      } else fail(400, "Fase inválida.");
      return true;
    },

    async scratch(ctx, { drawId }) {
      const d = needDevice(ctx);
      const draw = (await store.getDoc(drawId)) ?? fail(404, "Não encontrado.");
      if (draw.device !== d.id) fail(403, "Não é seu.");
      const m = await store.getDoc(draw.ref);
      if (m?.data.phase !== "revelacao") fail(409, "Ainda não é hora de raspar.");
      if (!draw.data.scratchedAt) await patch(draw, { scratchedAt: now() });
      return true;
    },

    // ---------------------------------------------------------------- base root

    async rootStart(ctx, { quizId }) {
      const d = needDevice(ctx);
      needPerm(ctx, "root");
      const quiz = (await store.getDoc(quizId)) ?? fail(404, "Quiz não encontrado.");
      // Tira opções vazias e reajusta os índices das respostas certas.
      const questions = (quiz.data.questions ?? [])
        .map((q) => {
          const keep = (q.options ?? []).map((o, i) => ({ o: String(o ?? "").trim(), i })).filter((x) => x.o).slice(0, 4);
          return {
            ...q,
            text: String(q.text ?? "").trim(),
            options: keep.map((x) => x.o),
            correct: keep.map((x, j) => ((q.correct ?? []).includes(x.i) ? j : -1)).filter((j) => j >= 0),
            timeLimit: [10, 20, 30, 60].includes(q.timeLimit) ? q.timeLimit : 20,
            pointsMode: ["normal", "dobro", "sem"].includes(q.pointsMode) ? q.pointsMode : "normal",
          };
        })
        .filter((q) => q.text && q.options.length >= 2 && q.correct.length);
      if (!questions.length) fail(400, "O quiz precisa de pelo menos uma pergunta completa (texto, opções e resposta certa).");
      // Encerra jogos antigos que ficaram abertos.
      for (const g of await store.findDocs("root_games", { limit: 20, order: "desc" })) {
        if (g.data.status !== "ended") await patch(g, { status: "ended" });
      }
      let code;
      for (let i = 0; i < 20; i++) {
        code = String(1000 + Math.floor(Math.random() * 9000));
        if (!(await store.findDocs("root_games", { uniqPrefix: `root_games:${code}` })).length) break;
      }
      const bg = String(quiz.data.background ?? "");
      const background = /^\/api\/files\/[a-z0-9]{15}$/.test(bg) || (bg.startsWith("data:image/") && bg.length < 14_000_000) ? bg : null;
      const game = await insert("root_games", d.id, quiz.id, {
        title: quiz.data.title || "Quiz da Base", code, status: "lobby", index: -1, questionStartedAt: null, questions, background,
      });
      await insert("notifications", d.id, "", { who: "Base Root", text: `${game.data.title} começando no telão. Bora jogar!`, icon: "root", color: "#B49CF0", href: "/" });
      return { id: game.id, code };
    },

    async rootGameByCode(ctx, { code }) {
      const games = await store.findDocs("root_games", { limit: 20, order: "desc" });
      const g = games.find((x) => x.data.code === String(code).trim() && x.data.status !== "ended");
      if (!g) fail(404, "Nenhum jogo com esse código.");
      return { id: g.id };
    },

    /** Jogo ativo mais recente (para o convite em qualquer tela). */
    async rootActive(ctx) {
      const [g] = await store.findDocs("root_games", { limit: 1, order: "desc" });
      if (!g || g.data.status === "ended") return null;
      return { id: g.id, title: g.data.title, code: g.data.code, status: g.data.status, index: g.data.index };
    },

    async rootGame(ctx, { id }) {
      let g = (await store.getDoc(id)) ?? fail(404, "Jogo não encontrado.");
      g = await closeIfTimeUp(g);
      return gameView(g, ctx);
    },

    async rootJoin(ctx, { gameId, nickname }) {
      const d = needDevice(ctx);
      const g = (await store.getDoc(gameId)) ?? fail(404, "Jogo não encontrado.");
      if (g.data.status === "ended" || g.data.status === "podium") fail(409, "O jogo já terminou.");
      if (g.data.status === "question") fail(409, "Espere a próxima pergunta para entrar.");
      const players = await store.findDocs("root_players", { ref: g.id });
      const mine = players.find((p) => p.device === d.id);
      const name = clip(nickname || d.nickname, 20).trim() || d.nickname;
      if (mine) return view(await patch(mine, { nickname: name }), ctx);
      if (players.length >= MAX_ROOT_PLAYERS) fail(409, "O jogo está cheio.");
      const doc = await insert("root_players", d.id, g.id, { nickname: name, score: 0, streak: 0, bestStreak: 0, correct: 0 }, `root_players:${g.id}:${d.id}`);
      return view(doc, ctx);
    },

    /** Avança o jogo. lobby -> question -> result -> leaderboard -> question ... -> podium -> ended */
    async rootAdvance(ctx, { gameId }) {
      needPerm(ctx, "root");
      let g = (await store.getDoc(gameId)) ?? fail(404, "Jogo não encontrado.");
      const s = g.data.status;
      const last = g.data.index >= g.data.questions.length - 1;
      if (s === "lobby") g = await startQuestion(g, 0);
      else if (s === "question") g = await closeQuestion(g);
      else if (s === "result") g = await patch(g, { status: "leaderboard" });
      else if (s === "leaderboard") g = last ? await finishGame(g) : await startQuestion(g, g.data.index + 1);
      else if (s === "podium") g = await patch(g, { status: "ended" });
      return gameView(g, ctx);
    },

    async rootAnswer(ctx, { gameId, choice }) {
      const d = needDevice(ctx);
      const g = (await store.getDoc(gameId)) ?? fail(404, "Jogo não encontrado.");
      if (g.data.status !== "question") fail(409, "Tempo esgotado");
      const q = g.data.questions[g.data.index];
      const elapsed = now() - g.data.questionStartedAt;
      if (elapsed > q.timeLimit * 1000 + ANSWER_GRACE_MS) fail(409, "Tempo esgotado");
      const players = await store.findDocs("root_players", { ref: g.id });
      const player = players.find((p) => p.device === d.id) ?? fail(403, "Você está só assistindo.");
      const qid = `${g.id}:${g.data.index}`;
      const ch = Number(choice);
      if (!Number.isInteger(ch) || ch < 0 || ch >= q.options.length) fail(400, "Resposta inválida.");
      const correct = (q.correct ?? []).includes(ch);
      const sc = scoreAnswer({ correct, elapsedMs: Math.min(elapsed, q.timeLimit * 1000), timeLimitS: q.timeLimit, pointsMode: q.pointsMode, prevStreak: player.data.streak ?? 0 });
      await insert("root_answers", d.id, qid, { choice: ch, elapsedMs: elapsed, correct, points: sc.points, streakAfter: sc.streak }, `root_answers:${qid}:${d.id}`);
      await patch(player, {
        score: (player.data.score ?? 0) + sc.points,
        streak: sc.streak,
        bestStreak: Math.max(player.data.bestStreak ?? 0, sc.streak),
        correct: (player.data.correct ?? 0) + (correct ? 1 : 0),
      });
      // Todos responderam: fecha a pergunta.
      const answers = await store.findDocs("root_answers", { ref: qid });
      if (answers.length >= players.length) await closeQuestion(await store.getDoc(g.id));
      return { locked: true };
    },

    // ---------------------------------------------------------------- direção: membros e tags

    async tagsList(ctx) {
      needDevice(ctx);
      return (await allTags()).map((t) => ({ id: t.id, ...t.data }));
    },

    async members(ctx) {
      needPerm(ctx, "membros", "tags");
      const [accounts, subs, tags] = await Promise.all([store.listDevices(), store.findDocs("push_subs", {}), allTags()]);
      const withPush = new Set(subs.map((s) => s.device));
      const tagName = new Map(tags.map((t) => [t.id, t.data.name]));
      return accounts
        .filter((a) => a.email)
        .map((a) => ({
          id: a.id, name: a.nickname, email: a.email, phone: a.profile?.phone ?? "", city: a.profile?.city ?? "", bairro: a.profile?.bairro ?? "",
          religion: a.profile?.religion ?? "", pg: a.profile?.pg ?? "", avatarColor: a.profile?.avatarColor, avatarUrl: a.profile?.avatarUrl,
          tags: (a.profile?.tags ?? []).filter((id) => tagName.has(id)), push: withPush.has(a.id), installed: !!a.profile?.installed,
          created: a.created, lastSeen: a.lastSeen,
        }))
        .sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
    },

    async setMemberTags(ctx, { accountId, tags }) {
      needPerm(ctx, "tags");
      const acc = (await store.getDevice(accountId)) ?? fail(404, "Membro não encontrado.");
      const all = await allTags();
      const valid = new Set(all.map((t) => t.id));
      const dir = all.find((t) => t.data.key === "diretoria");
      let next = [...new Set((tags ?? []).filter((t) => valid.has(t)))];
      // Só a Diretoria dá ou tira a tag Diretoria.
      if (dir && !can(ctx, "limpeza")) {
        const had = (acc.profile?.tags ?? []).includes(dir.id);
        next = next.filter((t) => t !== dir.id);
        if (had) next.push(dir.id);
      }
      // O telefone da Diretoria não perde a tag.
      if (dir && directorPhones.includes(normPhone(acc.profile?.phone)) && !next.includes(dir.id)) next.push(dir.id);
      await store.putDevice({ ...acc, profile: { ...acc.profile, tags: next } });
      await store.addChange(["members"]);
      return true;
    },

    /** Diretor: lista de membros com o cargo, o PG e os sábados de presença (check-ins). */
    async membersCargos(ctx) {
      if (!can(ctx, "limpeza")) fail(403, "Só o Diretor vê os cargos.");
      const [accounts, tags, checks] = await Promise.all([store.listDevices(), allTags(), store.findDocs("checkins", {})]);
      const sab = new Map();
      for (const c of checks) if (c.data.result === "ok") sab.set(c.device, (sab.get(c.device) ?? 0) + 1);
      return accounts
        .filter((a) => a.email)
        .map((a) => ({
          id: a.id, name: a.nickname, pg: a.profile?.pg ?? "", avatarColor: a.profile?.avatarColor ?? "#C6F432", avatarUrl: a.profile?.avatarUrl ?? null,
          cargo: cargoOf(a, tags), saturdays: sab.get(a.id) ?? 0, phoneDirector: directorPhones.includes(normPhone(a.profile?.phone)),
        }))
        .sort((x, y) => CARGOS.indexOf(x.cargo) - CARGOS.indexOf(y.cargo) || x.name.localeCompare(y.name, "pt-BR"));
    },

    /** Diretor troca o cargo de alguém. O último Diretor não pode deixar de ser Diretor. */
    async setCargo(ctx, { accountId, cargo }) {
      if (!can(ctx, "limpeza")) fail(403, "Só o Diretor troca cargos.");
      if (!CARGOS.includes(cargo)) fail(400, "Cargo inválido.");
      const acc = (await store.getDevice(accountId)) ?? fail(404, "Membro não encontrado.");
      const tags = await allTags();
      const cargoTagIds = new Set(tags.filter((t) => Object.values(CARGO_TAG).includes(t.data.key)).map((t) => t.id));
      const before = cargoOf(acc, tags);
      if (before === "diretor" && cargo !== "diretor") {
        const dir = tags.find((t) => t.data.key === "diretoria");
        const dirs = (await store.listDevices()).filter((a) => (a.profile?.tags ?? []).includes(dir?.id));
        if (dirs.length <= 1) fail(409, "A Base precisa de pelo menos um Diretor. Promova outra pessoa antes.");
        if (directorPhones.includes(normPhone(acc.profile?.phone))) fail(409, "Esse telefone é da Diretoria nas configurações do servidor. Ele volta a ser Diretor ao entrar.");
      }
      const target = tags.find((t) => t.data.key === CARGO_TAG[cargo]);
      const next = (acc.profile?.tags ?? []).filter((id) => !cargoTagIds.has(id));
      if (target) next.push(target.id);
      await store.putDevice({ ...acc, profile: { ...acc.profile, tags: next } });
      await store.addChange(["members"]);
      return { cargo };
    },

    /** Diretoria: gera uma senha nova para quem esqueceu (desconecta os outros aparelhos dessa conta). */
    async resetPassword(ctx, { accountId }) {
      needPerm(ctx, "limpeza");
      const acc = (await store.getDevice(accountId)) ?? fail(404, "Membro não encontrado.");
      const abc = "abcdefghjkmnpqrstuvwxyz23456789";
      let pw = "";
      for (let i = 0; i < 8; i++) pw += abc[Math.floor(Math.random() * abc.length)];
      await store.putDevice({ ...acc, passHash: await opts.hashPassword(pw) });
      await store.deleteSessionsOf?.(acc.id);
      return { password: pw };
    },

    async tagSave(ctx, { id, name, color, perms }) {
      needPerm(ctx, "tags");
      const n = clip(name, 30).trim();
      if (!n) fail(400, "Dê um nome à tag.");
      const ok = (perms ?? []).filter((p) => Object.keys(PERMS).includes(p));
      if (id) {
        const t = (await store.getDoc(id)) ?? fail(404, "Tag não encontrada.");
        if (t.data.key === "diretoria") fail(403, "A tag Diretoria não pode ser editada.");
        await patch(t, { name: n, color: clip(color, 20) || t.data.color, perms: ok });
      } else {
        await insert("tags", ctx.device.id, "", { key: null, name: n, color: clip(color, 20) || "#BFC9BC", perms: ok, system: false, sort: 50 + Math.floor(now() / 1000) % 1000 });
      }
      tagCache = null;
      return (await allTags()).map((t) => ({ id: t.id, ...t.data }));
    },

    async tagDelete(ctx, { id }) {
      needPerm(ctx, "tags");
      const t = (await store.getDoc(id)) ?? fail(404, "Tag não encontrada.");
      if (t.data.system) fail(403, "A tag Diretoria não pode ser apagada.");
      await store.deleteDoc(id);
      await store.addChange(["tags"]);
      tagCache = null;
      return true;
    },

    // ---------------------------------------------------------------- notificações (push)

    async pushKey() {
      return opts.vapidPublicKey ?? null;
    },

    async pushSubscribe(ctx, { subscription }) {
      const d = needDevice(ctx);
      const endpoint = String(subscription?.endpoint ?? "");
      if (!endpoint.startsWith("https://") || !subscription?.keys?.p256dh || !subscription?.keys?.auth) fail(400, "Inscrição inválida.");
      for (const old of await store.findDocs("push_subs", { uniqPrefix: `push:${endpoint}` })) await store.deleteDoc(old.id);
      await insert("push_subs", d.id, "", { subscription }, `push:${endpoint}`.slice(0, 190));
      return true;
    },

    async pushUnsubscribe(ctx, { endpoint }) {
      needDevice(ctx);
      for (const old of await store.findDocs("push_subs", { uniqPrefix: `push:${endpoint}` })) await store.deleteDoc(old.id);
      return true;
    },

    /** Envia um aviso para todos (ou para quem tem uma tag). */
    async broadcast(ctx, { title, text, tagId, href }) {
      const d = needDevice(ctx);
      needPerm(ctx, "notificar");
      const t = clip(text, 300).trim();
      if (!t) fail(400, "Escreva a mensagem.");
      const who = clip(title, 60).trim() || "Base Jovem";
      const link = clip(href, 120) || "/";
      if (!tagId) {
        await insert("notifications", d.id, "", { who, text: t, icon: "agenda", color: "#C8F169", href: link });
        return { sent: "todos" };
      }
      const targets = (await store.listDevices()).filter((a) => (a.profile?.tags ?? []).includes(tagId));
      for (const a of targets) await insert("notifications", d.id, a.id, { who, text: t, icon: "agenda", color: "#C8F169", href: link });
      return { sent: targets.length };
    },

    // ---------------------------------------------------------------- limpeza (só Diretoria)

    /** Gera a palavra que precisa ser digitada para confirmar a limpeza. */
    async cleanupChallenge(ctx) {
      const d = needDevice(ctx);
      needPerm(ctx, "limpeza");
      const words = ["GRACA", "SABADO", "MISSAO", "LOUVOR", "CAMINHO", "SEMENTE", "FAROL", "ALIANCA", "JORNADA", "COLHEITA"];
      const word = `${words[Math.floor(Math.random() * words.length)]}${10 + Math.floor(Math.random() * 90)}`;
      for (const old of await store.findDocs("cleanup_challenges", { device: d.id })) await store.deleteDoc(old.id);
      const doc = await insert("cleanup_challenges", d.id, "", { word, expires: now() + 10 * 60_000 });
      return { id: doc.id, word };
    },

    /** Apaga as categorias escolhidas. Exige a palavra de confirmação. */
    async cleanupRun(ctx, { challengeId, word, categories }) {
      const d = needDevice(ctx);
      needPerm(ctx, "limpeza");
      const ch = await store.getDoc(challengeId);
      if (!ch || ch.col !== "cleanup_challenges" || ch.device !== d.id || ch.data.expires < now()) fail(409, "A palavra expirou. Gere outra.");
      if (String(word ?? "").trim().toUpperCase() !== ch.data.word) fail(400, "A palavra não confere.");
      await store.deleteDoc(ch.id);
      const groups = {
        posts: ["posts", "amens", "comments", "saves", "post_votes"],
        stories: ["stories"],
        agenda: ["events", "event_going"],
        oracao: ["prayers", "prayer_praying"],
        grupos: ["groups", "group_messages", "pgs", "pg_polls", "pg_poll_votes", "pg_messages"],
        aoVivo: ["live_moments", "live_responses", "prayer_letters", "prayer_draws"],
        root: ["root_quizzes", "root_games", "root_players", "root_answers"],
        licao: ["answers"],
        notificacoes: ["notifications"],
        checkin: ["checkin_codes", "checkins"],
        pontos: ["points_ledger"],
        telao: ["screens", "presentations"],
      };
      const done = {};
      for (const cat of categories ?? []) {
        if (cat === "contasTeste") {
          let n = 0;
          for (const a of await store.listDevices()) if (!a.email) { await store.deleteDevice(a.id); n++; }
          done.contasTeste = n;
          continue;
        }
        const cols = groups[cat];
        if (!cols) continue;
        let n = 0;
        // A "Classe de sábado" fica: ela guarda quem vai à classe.
        const keep = cat === "agenda" ? (await store.findDocs("events", {})).filter((e) => e.data.href === "/sabado").map((e) => e.id) : [];
        for (const col of cols) {
          if (col === "event_going") n += await store.deleteCol(col, { keepRefs: keep });
          else n += await store.deleteCol(col, { keepIds: keep });
        }
        if (cat === "stories") {
          for (const a of await store.listDevices()) {
            if (a.profile?.myStory) await store.putDevice({ ...a, profile: { ...a.profile, myStory: null } });
          }
        }
        await store.addChange(cols);
        done[cat] = n;
      }
      return done;
    },

    // ---------------------------------------------------------------- check-in por QR Code

    /** Liderança: cria ou edita um QR Code de check-in. */
    async checkinCodeSave(ctx, input) {
      const d = needDevice(ctx);
      needPerm(ctx, "checkin");
      const name = clip(input.name, 60).trim();
      if (!name) fail(400, "Dê um nome ao check-in.");
      const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
      const points = Math.round(num(input.points));
      if (!(points > 0 && points <= 1000)) fail(400, "Pontos de 1 a 1000.");
      const lat = num(input.lat), lng = num(input.lng);
      if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) fail(400, "Marque o local no mapa.");
      const radius = Math.min(500, Math.max(50, Math.round(num(input.radius) || 150)));
      const startsAt = num(input.startsAt), endsAt = num(input.endsAt);
      if (!(startsAt > 0 && endsAt > startsAt)) fail(400, "O horário de fim precisa ser depois do início.");
      const lateAfter = input.lateAfter ? num(input.lateAfter) : null;
      if (lateAfter !== null && !(lateAfter > startsAt && lateAfter < endsAt)) fail(400, "O horário de atraso precisa ficar entre o início e o fim.");
      const data = {
        name, points, lat, lng, radius, placeLabel: clip(input.placeLabel, 80).trim() || "Comunidade 21",
        startsAt, endsAt, oncePerPerson: input.oncePerPerson !== false, rotate: input.rotate !== false,
        lateAfter, latePoints: lateAfter ? Math.max(1, Math.round(num(input.latePoints) || points / 2)) : null,
        draft: !!input.draft,
      };
      if (input.id) {
        const c = await store.getDoc(input.id);
        if (!c || c.col !== "checkin_codes") fail(404, "QR Code não encontrado.");
        await patch(c, data);
        return { id: c.id };
      }
      const c = await insert("checkin_codes", d.id, "", { ...data, createdBy: d.id });
      return { id: c.id };
    },

    async checkinCodeDelete(ctx, { id }) {
      needPerm(ctx, "checkin");
      const c = await store.getDoc(id);
      if (!c || c.col !== "checkin_codes") return true;
      await store.deleteDoc(c.id);
      await store.addChange(["checkin_codes"]);
      return true;
    },

    /** Liderança: lista de QR Codes com status e quantos check-ins. */
    async checkinCodes(ctx) {
      needPerm(ctx, "checkin");
      const codes = await store.findDocs("checkin_codes", { order: "desc" });
      const out = [];
      for (const c of codes) {
        const ok = (await store.findDocs("checkins", { ref: c.id })).filter((x) => x.data.result === "ok").length;
        out.push({ id: c.id, ...c.data, status: codeStatus(c), count: ok, created: c.created });
      }
      return out;
    },

    /** Liderança: o código que vai no QR (muda a cada 30 s, ou fixo para imprimir). */
    async checkinToken(ctx, { codeId, fixed }) {
      needPerm(ctx, "checkin");
      const c = await store.getDoc(codeId);
      if (!c || c.col !== "checkin_codes") fail(404, "QR Code não encontrado.");
      return checkinTokenFor(c, fixed);
    },

    /** Jovem: faz o check-in. Toda a conferência acontece aqui (servidor). */
    async checkinDo(ctx, { token, lat, lng, accuracy }) {
      const d = needDevice(ctx);
      const m = /^base21:checkin:([a-z0-9]{15}):(\d+|F):([0-9a-f]{16})$/.exec(String(token ?? "").trim());
      if (!m) return { result: "invalido" };
      const [, codeId, win, sig] = m;
      const c = await store.getDoc(codeId);
      const t = now();
      if (!c || c.col !== "checkin_codes" || c.data.draft) return { result: "invalido" };
      const record = (result, extra = {}) =>
        insert("checkins", d.id, c.id, { nickname: d.nickname, result, points: 0, ...extra });
      const base = { code: { name: c.data.name, placeLabel: c.data.placeLabel } };

      // 1. assinatura e janela de 30 s (aceita a atual e a anterior)
      const cur = Math.floor(t / CHECKIN_WINDOW);
      const winOk = c.data.rotate ? win !== "F" && (Number(win) === cur || Number(win) === cur - 1) : win === "F";
      if (!winOk || sig !== (await sign(c.id, win))) {
        await record("qr_expirado");
        return { ...base, result: "qr_expirado" };
      }
      // 2. horário
      if (t < c.data.startsAt || t > c.data.endsAt) {
        await record("fora_do_horario");
        return { ...base, result: "fora_do_horario", startsAt: c.data.startsAt, endsAt: c.data.endsAt };
      }
      // 3. já fez
      if (c.data.oncePerPerson) {
        const first = (await store.findDocs("checkins", { ref: c.id, device: d.id })).find((x) => x.data.result === "ok");
        if (first) {
          await record("repetido");
          return { ...base, result: "repetido", firstAt: first.created };
        }
      }
      // 4. local
      const la = Number(lat), lo = Number(lng), acc = Math.max(0, Number(accuracy) || 0);
      if (!Number.isFinite(la) || !Number.isFinite(lo)) return { ...base, result: "sem_local" };
      if (acc > 150) return { ...base, result: "impreciso", accuracy: Math.round(acc) };
      const dist = haversine(la, lo, c.data.lat, c.data.lng);
      if (dist - Math.min(acc, 100) > c.data.radius) {
        await record("longe", { lat: la, lng: lo, accuracy: acc, distance: Math.round(dist) });
        return { ...base, result: "longe", distance: Math.round(dist) };
      }
      // 5. pontos (menos para quem chegou atrasado)
      const pts = c.data.lateAfter && t > c.data.lateAfter ? c.data.latePoints : c.data.points;
      try {
        await insert("checkins", d.id, c.id, {
          nickname: d.nickname, result: "ok", points: pts, lat: la, lng: lo, accuracy: acc, distance: Math.round(dist),
        }, c.data.oncePerPerson ? `checkin:${c.id}:${d.id}` : null);
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) return { ...base, result: "repetido", firstAt: t };
        throw e;
      }
      await addPoints(d.id, "checkin", c.id, pts, `Check-in · ${c.data.name}`);
      // Sábado na classe: conta um por dia de sábado.
      const local = new Date(t - 3 * 3600_000);
      let acc2 = await store.getDevice(d.id);
      if (local.getUTCDay() === 6) {
        const day = local.toISOString().slice(0, 10);
        if (acc2.profile.lastCheckin !== day) {
          acc2 = { ...acc2, profile: { ...acc2.profile, lastCheckin: day, saturdays: (acc2.profile.saturdays ?? 0) + 1 } };
          await store.putDevice(acc2);
        }
      }
      const total = (await store.findDocs("points_ledger", { device: d.id })).reduce((s, x) => s + (x.data.points ?? 0), 0);
      return { ...base, result: "ok", points: pts, late: pts !== c.data.points, at: t, saturdays: acc2.profile.saturdays ?? 0, total };
    },

    /** Liderança: quem fez check-in (e as tentativas recusadas). */
    async checkinReport(ctx, { codeId }) {
      needPerm(ctx, "checkin");
      const c = await store.getDoc(codeId);
      if (!c || c.col !== "checkin_codes") fail(404, "QR Code não encontrado.");
      const all = await store.findDocs("checkins", { ref: c.id });
      return {
        code: { id: c.id, ...c.data, status: codeStatus(c) },
        okCount: all.filter((x) => x.data.result === "ok").length,
        attempts: all
          .map((x) => ({ id: x.id, device: x.device, name: x.data.nickname, at: x.created, result: x.data.result, points: x.data.points ?? 0, distance: x.data.distance ?? null }))
          .sort((a, b) => b.at - a.at),
      };
    },

    /** Meus pontos: total do trimestre, posição na Base e histórico. */
    async myPoints(ctx) {
      const d = needDevice(ctx);
      const t = now();
      const qs = quarterStart(t);
      const all = await store.findDocs("points_ledger", {});
      const byDev = new Map();
      for (const x of all) if (x.created >= qs) byDev.set(x.device, (byDev.get(x.device) ?? 0) + (x.data.points ?? 0));
      const mine = byDev.get(d.id) ?? 0;
      const ranking = [...byDev.values()].sort((a, b) => b - a);
      const position = mine > 0 ? ranking.indexOf(mine) + 1 : ranking.length + 1;
      const above = ranking.filter((v) => v > mine);
      const next = above.length ? above[above.length - 1] : null;
      return {
        quarterTotal: mine,
        total: all.filter((x) => x.device === d.id).reduce((s, x) => s + (x.data.points ?? 0), 0),
        position,
        players: Math.max(ranking.length, position),
        nextGap: next !== null ? next - mine : null,
        items: all
          .filter((x) => x.device === d.id)
          .sort((a, b) => b.created - a.created)
          .slice(0, 100)
          .map((x) => ({ id: x.id, source: x.data.source, label: x.data.label, points: x.data.points, at: x.created })),
      };
    },

    // ---------------------------------------------------------------- tempo real

    async sync(ctx, { after = 0 }) {
      return store.changesAfter(after);
    },
  };

  // ------------------------------------------------------------------ telão e controle remoto
  //
  // Uma "sala" (screens) é um computador ligado no telão. Ele não tem conta: guarda uma
  // chave secreta no navegador e só lê o que o professor que pareou mandou mostrar.
  // O celular do professor (tag telao) pareia pelo código de 4 dígitos e manda comandos.

  const SCREEN_MODES = ["inicio", "slides", "root", "enquete", "envelope", "checkin"];
  /** Duração da animação do sorteio no telão; os celulares recebem o pedido no fim dela. */
  const DRAW_SHOW_MS = 8000;
  const ONLINE_MS = 45_000;

  const freshState = () => ({ mode: "inicio", refs: {}, step: 0, blackout: false, notice: "", controller: null, controllerName: "", at: now() });

  async function screenByKey(key) {
    if (!key || String(key).length < 20) fail(401, "Telão não identificado.");
    const [s] = await store.findDocs("screens", { uniqPrefix: `screens:key:${await opts.sha256(String(key))}` });
    return s ?? null;
  }
  async function screenById(id) {
    const s = await store.getDoc(String(id ?? ""));
    if (!s || s.col !== "screens") fail(404, "Telão não encontrado. Pareie de novo.");
    return s;
  }
  /** Ações do controle: quem tem a tag telao comanda os modos pelo telão. */
  const asController = (ctx) => ({ ...ctx, perms: new Set([...ctx.perms, "root", "envelope", "aoVivo", "checkin"]) });

  /** Resumo da sala para o celular do professor. */
  function screenInfo(s, ctx) {
    const st = s.data.state;
    return {
      id: s.id, name: s.data.name, code: s.data.code, state: { ...st, refId: st.refs?.[st.mode] ?? null },
      online: now() - (s.data.seenAt ?? 0) < ONLINE_MS,
      iControl: st.controller === ctx.device?.id,
      serverNow: now(),
    };
  }

  async function pollView(m) {
    if (!m || m.col !== "live_moments") return null;
    const responses = await store.findDocs("live_responses", { ref: m.id });
    const counts = (m.data.options ?? []).map((_, i) => responses.filter((r) => r.data.option === i).length);
    return { id: m.id, question: m.data.question, options: m.data.options ?? [], counts, total: responses.length, status: m.data.status, showResults: m.data.showResults !== false, kind: m.data.kind };
  }

  async function envelopeView(m) {
    if (!m || m.col !== "live_moments" || m.data.kind !== "oracao") return null;
    // Só a quantidade e a ordem de chegada: o telão não sabe de quem é cada envelope.
    const letters = (await store.findDocs("prayer_letters", { ref: m.id })).filter((l) => !l.data.hidden);
    return {
      id: m.id, title: m.data.question, phase: m.data.phase, status: m.data.status,
      letters: letters.map((l) => ({ id: l.id, at: l.created })),
      drawnAt: m.data.drawnAt ?? null, revealAt: m.data.revealAt ?? null,
    };
  }

  async function presentationView(p) {
    if (!p || p.col !== "presentations") return null;
    return { id: p.id, title: p.data.title, source: p.data.source, slides: p.data.slides ?? [], base: p.data.base ?? null, created: p.created, createdBy: p.data.createdByName ?? "" };
  }

  /** O que o telão mostra agora (o conteúdo do modo escolhido). */
  async function screenContent(s) {
    const st = s.data.state;
    const ref = st.refs?.[st.mode];
    const doc = ref ? await store.getDoc(ref) : null;
    if (st.mode === "slides") return { presentation: await presentationView(doc) };
    if (st.mode === "root") return { gameId: doc && doc.col === "root_games" && doc.data.status !== "ended" ? doc.id : null };
    if (st.mode === "enquete") return { poll: await pollView(doc) };
    if (st.mode === "envelope") return { envelope: await envelopeView(doc) };
    if (st.mode === "checkin") {
      if (!doc || doc.col !== "checkin_codes") return { checkin: null };
      const ok = (await store.findDocs("checkins", { ref: doc.id })).filter((x) => x.data.result === "ok").sort((a, b) => b.created - a.created);
      return { checkin: { ...(await checkinTokenFor(doc, false)), okCount: ok.length, recent: ok.slice(0, 3).map((x) => ({ id: x.id, device: x.device, name: x.data.nickname, at: x.created })) } };
    }
    return {};
  }

  async function setScreenState(s, changes) {
    return patch(s, { state: { ...s.data.state, ...changes, at: now() } });
  }

  /** Painel do controle: listas para escolher e o resumo do que está no telão. */
  async function controlPanel(s, ctx) {
    const st = s.data.state;
    const ref = st.refs?.[st.mode] ?? null;
    const doc = ref ? await store.getDoc(ref) : null;
    const out = { mode: st.mode };
    const nameOf = async (id) => (await store.getDevice(id))?.nickname ?? "";
    if (st.mode === "slides") {
      out.presentations = await Promise.all(
        (await store.findDocs("presentations", { order: "desc", limit: 50 })).map(async (p) => ({ ...(await presentationView(p)), slides: undefined, count: (p.data.slides ?? []).length, thumb: p.data.slides?.[0] ?? null })),
      );
      out.presentation = await presentationView(doc);
    } else if (st.mode === "root") {
      const quizzes = await store.findDocs("root_quizzes", { order: "desc" });
      out.quizzes = [];
      for (const q of quizzes) {
        out.quizzes.push({ id: q.id, title: q.data.title || "Quiz sem nome", questions: (q.data.questions ?? []).length, by: q.device === "sistema" ? "Base" : await nameOf(q.device), created: q.created });
      }
      if (doc && doc.col === "root_games" && doc.data.status !== "ended") {
        out.game = { id: doc.id, title: doc.data.title, code: doc.data.code, status: doc.data.status, index: doc.data.index, total: doc.data.questions.length, players: (await store.findDocs("root_players", { ref: doc.id })).length };
      }
    } else if (st.mode === "enquete") {
      const moments = (await store.findDocs("live_moments", { order: "desc", limit: 40 })).filter((m) => m.data.kind === "enquete");
      out.polls = moments.slice(0, 15).map((m) => ({ id: m.id, question: m.data.question, options: (m.data.options ?? []).length, status: m.data.status, created: m.created }));
      out.poll = await pollView(doc);
    } else if (st.mode === "envelope") {
      const moments = (await store.findDocs("live_moments", { order: "desc", limit: 40 })).filter((m) => m.data.kind === "oracao");
      out.envelopes = moments.slice(0, 10).map((m) => ({ id: m.id, title: m.data.question, phase: m.data.phase, status: m.data.status, created: m.created }));
      const env = await envelopeView(doc);
      out.envelope = env ? { ...env, letters: env.letters.length } : null;
    } else if (st.mode === "checkin") {
      out.codes = await ops.checkinCodes(asController(ctx));
      out.code = out.codes.find((c) => c.id === ref) ?? null;
    }
    return out;
  }

  async function needScreenControl(ctx, id) {
    needDevice(ctx);
    needPerm(ctx, "telao");
    const s = await screenById(id);
    const st = s.data.state;
    if (st.controller && st.controller !== ctx.device.id) fail(409, `Controlado por ${st.controllerName || "outra pessoa"}. Toque em "Assumir controle".`);
    return s;
  }

  Object.assign(ops, {
    /** Telão: abre (ou recupera) a sala deste computador pela chave que ele guarda. */
    async screenOpen(ctx, { key }) {
      let s = await screenByKey(key);
      if (!s) {
        const used = new Set((await store.findDocs("screens", {})).map((x) => x.data.code));
        let code;
        for (let i = 0; i < 50; i++) {
          code = String(1000 + Math.floor(Math.random() * 9000));
          if (!used.has(code)) break;
        }
        s = await insert("screens", "telao", "", { name: "Sala da Base", code, state: freshState(), seenAt: now() }, `screens:key:${await opts.sha256(String(key))}`);
      }
      return ops.screenView(ctx, { key });
    },

    /** Telão: estado atual e o conteúdo do modo. Também marca o telão como ligado. */
    async screenView(ctx, { key }) {
      let s = (await screenByKey(key)) ?? fail(404, "Sala não encontrada.");
      if (now() - (s.data.seenAt ?? 0) > 15_000) {
        // Só marca a hora: não precisa avisar os aparelhos.
        const data = { ...s.data, seenAt: now() };
        await store.updateDoc(s.id, data, now());
        s = { ...s, data };
      }
      const st = s.data.state;
      return {
        id: s.id, name: s.data.name, code: s.data.code,
        state: { mode: st.mode, refId: st.refs?.[st.mode] ?? null, step: st.step ?? 0, blackout: !!st.blackout, notice: st.notice ?? "", controllerName: st.controller ? st.controllerName : "", at: st.at },
        content: await screenContent(s),
        serverNow: now(),
      };
    },

    /** Celular: pareia com o telão pelo código de 4 dígitos. */
    async screenPair(ctx, { code }) {
      const d = needDevice(ctx);
      needPerm(ctx, "telao");
      const c = String(code ?? "").replace(/\D/g, "");
      let s = (await store.findDocs("screens", {})).find((x) => x.data.code === c) ?? fail(404, "Nenhum telão com esse código. Confira o número na tela do computador.");
      if (!s.data.state.controller) s = await setScreenState(s, { controller: d.id, controllerName: d.nickname });
      return { ...screenInfo(s, ctx), panel: await controlPanel(s, ctx) };
    },

    /** Celular: estado do telão e o painel do modo atual. */
    async screenGet(ctx, { id }) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      const s = await screenById(id);
      return { ...screenInfo(s, ctx), panel: await controlPanel(s, ctx) };
    },

    /** Celular: assume o controle (os outros passam a ver "Controlado por ..."). */
    async screenTake(ctx, { id }) {
      const d = needDevice(ctx);
      needPerm(ctx, "telao");
      const s = await setScreenState(await screenById(id), { controller: d.id, controllerName: d.nickname });
      return { ...screenInfo(s, ctx), panel: await controlPanel(s, ctx) };
    },

    /** Celular: comando para o telão. */
    async screenCmd(ctx, { id, cmd, ...a }) {
      let s = await needScreenControl(ctx, id);
      const act = asController(ctx);
      const st = s.data.state;
      const refs = { ...(st.refs ?? {}) };
      const ref = refs[st.mode];
      const doc = ref ? await store.getDoc(ref) : null;

      // Escolhe sozinho o que faz sentido ao entrar num modo sem nada escolhido.
      const pickDefault = async (mode) => {
        if (refs[mode]) return;
        if (mode === "root") refs.root = (await ops.rootActive(act))?.id;
        if (mode === "enquete" || mode === "envelope") {
          // Enquete: também mostra o quiz, a pergunta ou o aviso lançado pela tela Ao vivo.
          const fits = (k) => (mode === "envelope" ? k === "oracao" : k !== "oracao");
          const m = (await store.findDocs("live_moments", { order: "desc", limit: 10 })).find((x) => fits(x.data.kind) && x.data.status === "live");
          if (m) refs[mode] = m.id;
        }
        if (mode === "checkin") {
          const c = (await store.findDocs("checkin_codes", { order: "desc" })).find((x) => codeStatus(x) === "no_ar");
          if (c) refs.checkin = c.id;
        }
      };

      switch (cmd) {
        case "set_mode": {
          if (!SCREEN_MODES.includes(a.mode)) fail(400, "Modo inválido.");
          await pickDefault(a.mode);
          s = await setScreenState(s, { mode: a.mode, refs, step: a.mode === "slides" ? st.slideSteps?.[refs.slides] ?? 0 : 0, blackout: false });
          break;
        }
        case "select": {
          // Escolhe a apresentação, enquete, envelope ou QR do modo atual.
          refs[st.mode] = String(a.refId ?? "") || null;
          if (st.mode === "enquete" && refs.enquete) {
            const m = await store.getDoc(refs.enquete);
            if (m?.data.status !== "live") await ops.liveReopen(act, { id: refs.enquete });
          }
          if (st.mode === "envelope" && refs.envelope) {
            const m = await store.getDoc(refs.envelope);
            if (m?.data.status !== "live") await ops.liveReopen(act, { id: refs.envelope });
          }
          // Slides: volta no slide em que a apresentação parou.
          s = await setScreenState(s, { refs, step: st.mode === "slides" ? st.slideSteps?.[refs.slides] ?? 0 : 0 });
          break;
        }
        case "next":
        case "prev":
        case "goto": {
          const dir = cmd === "next" ? 1 : cmd === "prev" ? -1 : 0;
          if (st.mode === "slides") {
            const total = (doc?.data.slides ?? []).length;
            if (!total) fail(409, "Escolha uma apresentação primeiro.");
            const step = Math.min(total - 1, Math.max(0, cmd === "goto" ? Number(a.step) || 0 : (st.step ?? 0) + dir));
            s = await setScreenState(s, { step, slideSteps: { ...(st.slideSteps ?? {}), [doc.id]: step } });
          } else if (st.mode === "root") {
            if (!doc || doc.col !== "root_games" || doc.data.status === "ended") fail(409, "Escolha um quiz e libere no telão primeiro.");
            if (dir < 0) fail(409, "No Base Root o jogo só anda para a frente.");
            await ops.rootAdvance(act, { gameId: doc.id });
          } else if (st.mode === "enquete") {
            if (!doc) fail(409, "Escolha ou crie uma enquete primeiro.");
            if (dir > 0 && doc.data.status === "live") await ops.liveEnd(act, { id: doc.id });
            else if (dir < 0 && doc.data.status !== "live") await ops.liveReopen(act, { id: doc.id });
          } else if (st.mode === "envelope") {
            if (!doc) fail(409, "Abra um envelope primeiro.");
            if (dir < 0) fail(409, "O envelope só anda para a frente (coleta, sorteio, revelação).");
            const nextPhase = { coleta: "sorteio", sorteio: "revelacao" }[doc.data.phase];
            if (!nextPhase) fail(409, "O envelope já está na revelação.");
            await ops.prayerPhase(act, { momentId: doc.id, phase: nextPhase });
          } else fail(409, "Este modo não tem etapas.");
          break;
        }
        case "blackout":
          s = await setScreenState(s, { blackout: !!a.on });
          break;
        case "notice":
          s = await setScreenState(s, { notice: clip(a.text, 140).trim() });
          break;
        case "rename":
          s = await patch(s, { name: clip(a.name, 40).trim() || "Sala da Base" });
          break;
        case "start_quiz": {
          if (!a.quizId) fail(400, "Escolha um quiz primeiro.");
          const g = await ops.rootStart(act, { quizId: a.quizId });
          refs.root = g.id;
          s = await setScreenState(s, { mode: "root", refs, blackout: false });
          break;
        }
        case "end_quiz": {
          if (doc?.col === "root_games" && doc.data.status !== "ended") await patch(doc, { status: "ended" });
          refs.root = null;
          s = await setScreenState(s, { refs });
          break;
        }
        case "poll_new": {
          const r = await ops.liveLaunch(act, { kind: "enquete", question: a.question, options: (a.options ?? []).slice(0, 4), showResults: a.showResults !== false });
          refs.enquete = r.id;
          s = await setScreenState(s, { mode: "enquete", refs });
          break;
        }
        case "poll_toggle": {
          if (!doc || doc.col !== "live_moments") fail(409, "Escolha uma enquete primeiro.");
          if (a.showResults !== undefined) await patch(doc, { showResults: !!a.showResults });
          if (a.open === true && doc.data.status !== "live") await ops.liveReopen(act, { id: doc.id });
          if (a.open === false && doc.data.status === "live") await ops.liveEnd(act, { id: doc.id });
          break;
        }
        case "envelope_new": {
          const r = await ops.liveLaunch(act, { kind: "oracao", question: clip(a.title, 80).trim() || "Envelope de oração" });
          refs.envelope = r.id;
          s = await setScreenState(s, { mode: "envelope", refs });
          break;
        }
        case "envelope_phase": {
          if (!doc) fail(409, "Abra um envelope primeiro.");
          await ops.prayerPhase(act, { momentId: doc.id, phase: a.phase });
          break;
        }
        case "end_all": {
          // Encerra tudo o que está ao vivo: momentos (enquete, quiz, pergunta, aviso, envelope)
          // e jogos do Base Root. O telão volta para a tela inicial.
          await endLive();
          for (const g of await store.findDocs("root_games", { limit: 20, order: "desc" })) {
            if (g.data.status !== "ended") await patch(g, { status: "ended" });
          }
          refs.root = null;
          s = await setScreenState(s, { mode: "inicio", refs, blackout: false });
          break;
        }
        default:
          fail(400, "Comando desconhecido.");
      }
      s = await store.getDoc(s.id);
      return { ...screenInfo(s, ctx), panel: await controlPanel(s, ctx) };
    },

    // ---------------------------------------------------------------- apresentações (slides)

    async presentations(ctx) {
      needPerm(ctx, "telao");
      const list = await store.findDocs("presentations", { order: "desc", limit: 100 });
      return Promise.all(list.map(async (p) => ({ ...(await presentationView(p)), mine: p.device === ctx.device?.id })));
    },

    async presentationGet(ctx, { id }) {
      needPerm(ctx, "telao");
      const p = await store.getDoc(String(id ?? ""));
      return (await presentationView(p)) ?? fail(404, "Apresentação não encontrada.");
    },

    /**
     * Salva uma apresentação. Cada slide é uma imagem 1920x1080 já enviada (url).
     * Slides da Base guardam também o texto, para dar para editar depois.
     */
    async presentationSave(ctx, { id, title, source, slides, base }) {
      const d = needDevice(ctx);
      needPerm(ctx, "telao");
      if (!["base", "canva", "pptx", "pdf"].includes(source)) fail(400, "Origem inválida.");
      // Guarda o endereço curto da imagem (/api/files/...); no modo demo, a própria imagem.
      const list = (Array.isArray(slides) ? slides : [])
        .slice(0, 200)
        .map((u) => {
          const v = String(u ?? "");
          const f = /\/api\/files\/([a-z0-9]{15})$/.exec(v);
          if (f) return `/api/files/${f[1]}`;
          return /^data:image\/(png|jpeg|webp);base64,/.test(v) ? v : "";
        })
        .filter(Boolean);
      if (!list.length) fail(400, "A apresentação precisa de pelo menos um slide.");
      const data = {
        title: clip(title, 80).trim() || "Apresentação sem nome", source, slides: list,
        base: source === "base" && Array.isArray(base) ? base.slice(0, 200).map((b) => ({ title: clip(b?.title, 120), subtitle: clip(b?.subtitle, 240), color: clip(b?.color, 20) })) : null,
      };
      if (id) {
        const p = await store.getDoc(id);
        if (!p || p.col !== "presentations") fail(404, "Apresentação não encontrada.");
        await patch(p, data);
        return { id: p.id };
      }
      const p = await insert("presentations", d.id, "", { ...data, createdByName: d.nickname });
      return { id: p.id };
    },

    async presentationDelete(ctx, { id }) {
      needPerm(ctx, "telao");
      const p = await store.getDoc(String(id ?? ""));
      if (!p || p.col !== "presentations") return true;
      await store.deleteDoc(p.id);
      await store.addChange(["presentations"]);
      return true;
    },
  });

  // ------------------------------------------------------------------ Base Lyrics (projeção instalável)
  //
  // O programa do notebook é um telão (screens) com conta da liderança. Ele guarda os PINs
  // (só o hash vem para cá), espelha o que está no telão (mirror) e busca os comandos dos
  // celulares que estão fora do Wi-Fi da igreja (lyrics_cmds). Os celulares entram pelo
  // código da sala + PIN e recebem um token de controle (lyrics_ctrl) com o papel.

  const LYRICS_ONLINE_MS = 20_000;
  const CTRL_TTL_MS = 12 * 3600_000;
  const pinHash = (screenId, pin) => opts.sha256(`lyrics-pin:${screenId}:${String(pin ?? "").replace(/\D/g, "")}`);

  async function lyricsRoomByCode(code) {
    const c = String(code ?? "").replace(/\D/g, "");
    const s = (await store.findDocs("screens", {})).find((x) => x.data.code === c && x.data.lyrics);
    return s ?? fail(404, "Nenhum Base Lyrics com esse código. Confira o número no programa.");
  }
  async function lyricsCtrl(screenId, token) {
    if (!token || String(token).length < 20) fail(401, "Entre de novo com o PIN.");
    const [c] = await store.findDocs("lyrics_ctrl", { uniqPrefix: `lyrics_ctrl:${await opts.sha256(String(token))}` });
    if (!c || c.ref !== screenId || c.data.exp < now()) fail(401, "Entre de novo com o PIN.");
    return c;
  }
  const lyricsOnline = (s) => now() - (s.data.lyricsSeenAt ?? 0) < LYRICS_ONLINE_MS;
  const songView = (d) => ({ id: d.id, type: d.data.type ?? "musica", title: d.data.title, author: d.data.author ?? "", key: d.data.key ?? "", parts: d.data.parts ?? [], updated: d.updated });
  const orderView = (d) => ({ id: d.id, date: d.data.date, title: d.data.title, items: d.data.items ?? [], updated: d.updated, byName: d.data.byName ?? "" });

  /** Grava com id escolhido pelo cliente (fila offline do programa): o mesmo id nunca entra duas vezes. */
  async function upsertWithId(col, ctx, id, data) {
    const old = id ? await store.getDoc(id) : null;
    if (old && old.col !== col) fail(409, "Id em uso.");
    if (old) return patch(old, data);
    const t = now();
    const doc = { id: id || newId(), col, device: ctx.device.id, ref: "", uniq: null, data, created: t, updated: t };
    await store.insertDoc(doc);
    await store.addChange([col]);
    return doc;
  }

  Object.assign(ops, {
    /** Programa: liga o Base Lyrics nesta sala e guarda os PINs (só o hash). */
    async lyricsSetup(ctx, { key, pinOp, pinLeader, name }) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      let s = (await screenByKey(key)) ?? fail(404, "Sala não encontrada.");
      for (const p of [pinOp, pinLeader]) if (!/^\d{4}$/.test(String(p ?? ""))) fail(400, "PIN de 4 números.");
      if (pinOp === pinLeader) fail(400, "Os PINs do operador e do líder precisam ser diferentes.");
      s = await patch(s, {
        name: clip(name, 40).trim() || s.data.name,
        lyrics: { ...(s.data.lyrics ?? {}), pinOp: await pinHash(s.id, pinOp), pinLeader: await pinHash(s.id, pinLeader), owner: ctx.device.id },
        lyricsSeenAt: now(),
        state: { ...s.data.state, controller: ctx.device.id, controllerName: ctx.device.nickname },
      });
      return { id: s.id, code: s.data.code, name: s.data.name };
    },

    /** Celular: o que aparece ao ler o QR (antes de conectar). Nada de PIN aqui. */
    async lyricsRoomInfo(ctx, { code }) {
      const s = await lyricsRoomByCode(code);
      const cargo = ctx.device ? cargoOf(ctx.device, await allTags()) : null;
      return {
        name: s.data.name,
        code: s.data.code,
        online: lyricsOnline(s),
        account: ctx.device ? { name: ctx.device.nickname, cargo, operador: cargo !== "jovem" || can(ctx, "telao") } : null,
      };
    },

    /**
     * Celular: entra na sala. Com a conta da liderança (Diretor, Coordenador, Professor) = operador, sem PIN.
     * Sem conta: nome + PIN (no máximo 5 tentativas por minuto).
     */
    async lyricsJoin(ctx, { code, pin, name }) {
      const s = await lyricsRoomByCode(code);
      let role = null;
      if (!pin && ctx.device && (can(ctx, "telao") || cargoOf(ctx.device, await allTags()) !== "jovem")) role = "operador";
      else if (!pin) fail(403, "Sua conta não é da liderança. Entre com o PIN que aparece no computador.");
      else {
        const tries = (await store.findDocs("lyrics_tries", { ref: s.id, order: "desc", limit: 10 })).filter((t) => now() - t.created < 60_000);
        if (tries.length >= 5) fail(429, "Muitas tentativas. Espere um minuto.");
        const h = await pinHash(s.id, pin);
        if (h === s.data.lyrics.pinOp) role = "operador";
        else if (h === s.data.lyrics.pinLeader) role = "lider";
        else {
          await insert("lyrics_tries", ctx.device?.id ?? "", s.id, {});
          fail(403, "PIN errado.");
        }
      }
      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      const who = (role === "operador" && !pin ? ctx.device?.nickname : clip(name ?? "", 30).trim()) || ctx.device?.nickname || "";
      await insert("lyrics_ctrl", ctx.device?.id ?? "", s.id, { role, name: who, exp: now() + CTRL_TTL_MS }, `lyrics_ctrl:${await opts.sha256(token)}`);
      return { screenId: s.id, token, role, name: s.data.name, who, account: !pin && !!ctx.device };
    },

    /** Celular: o que está no telão agora (espelho do programa). */
    async lyricsView(ctx, { screenId, token }) {
      const c = await lyricsCtrl(String(screenId ?? ""), token);
      const s = await screenById(c.ref);
      return { name: s.data.name, code: s.data.code, role: c.data.role, online: lyricsOnline(s), mirror: s.data.lyrics?.mirror ?? null, serverNow: now() };
    },

    /** Celular: manda um comando. Fica na fila até o programa buscar (alguns décimos de segundo). */
    async lyricsCmd(ctx, { screenId, token, cmd }) {
      const c = await lyricsCtrl(String(screenId ?? ""), token);
      const p = parseLyricsCommand(cmd);
      if (!p.ok) fail(400, p.error);
      if (!canRunLyrics(c.data.role, p.cmd.type)) fail(403, "Seu papel não pode fazer isso.");
      const s = await screenById(c.ref);
      if (!lyricsOnline(s)) fail(409, "O programa do telão está sem internet agora.");
      await insert("lyrics_cmds", ctx.device?.id ?? "", s.id, { cmd: p.cmd, role: c.data.role, by: c.data.name });
      return true;
    },

    /** Programa: busca os comandos da fila (e marca que está ligado). */
    async lyricsPull(ctx, { key }) {
      const s = (await screenByKey(key)) ?? fail(404, "Sala não encontrada.");
      await store.updateDoc(s.id, { ...s.data, lyricsSeenAt: now(), seenAt: now() }, now());
      const cmds = await store.findDocs("lyrics_cmds", { ref: s.id });
      for (const c of cmds) await store.deleteDoc(c.id);
      // Comando velho (programa estava fora) não vale mais.
      return cmds.filter((c) => now() - c.created < 30_000).map((c) => ({ id: c.id, cmd: c.data.cmd, role: c.data.role, by: c.data.by, at: c.created }));
    },

    /** Programa: espelha o que está no telão para os celulares. */
    async lyricsPush(ctx, { key, mirror }) {
      const s = (await screenByKey(key)) ?? fail(404, "Sala não encontrada.");
      if (JSON.stringify(mirror ?? null).length > 80_000) fail(413, "Estado grande demais.");
      await patch(s, { lyrics: { ...(s.data.lyrics ?? {}), mirror: mirror ?? null }, lyricsSeenAt: now(), seenAt: now() });
      return { serverNow: now() };
    },

    /** Painel: salas do Base Lyrics (para entrar como operador sem PIN). */
    async lyricsRooms(ctx) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      return (await store.findDocs("screens", {})).filter((s) => s.data.lyrics).map((s) => ({ id: s.id, code: s.data.code, name: s.data.name, online: lyricsOnline(s) }));
    },

    /** Programa: tudo o que ele precisa ter no notebook (letras, ordem, slides e quizzes). */
    async lyricsLibrary(ctx) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      const today = new Date(now() - 2 * 86400_000).toISOString().slice(0, 10);
      const quizzes = await store.findDocs("root_quizzes", { order: "desc", limit: 100 });
      return {
        songs: (await store.findDocs("songs", {})).map(songView),
        orders: (await store.findDocs("lyrics_orders", {})).map(orderView).filter((o) => o.date >= today),
        presentations: await Promise.all((await store.findDocs("presentations", { order: "desc", limit: 60 })).map(presentationView)),
        quizzes: quizzes.map((q) => ({ id: q.id, title: q.data.title || "Quiz sem nome", questions: (q.data.questions ?? []).map((x) => ({ text: x.text ?? "", options: x.options ?? [], correct: x.correct ?? [], timeLimit: x.timeLimit ?? 20 })), updated: q.updated })),
        serverNow: now(),
      };
    },

    async songs(ctx) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      return (await store.findDocs("songs", {})).map(songView).sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    },

    async songSave(ctx, song) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      const r = songSchema.safeParse(song);
      if (!r.success) fail(400, "Confira o título e as telas da música.");
      const { id, ...data } = r.data;
      return songView(await upsertWithId("songs", ctx, id, data));
    },

    async songDelete(ctx, { id }) {
      needPerm(ctx, "telao");
      const d = await store.getDoc(String(id ?? ""));
      if (d?.col === "songs") {
        await store.deleteDoc(d.id);
        await store.addChange(["songs"]);
      }
      return true;
    },

    async lyricsOrders(ctx) {
      needDevice(ctx);
      needPerm(ctx, "telao");
      return (await store.findDocs("lyrics_orders", {})).map(orderView).sort((a, b) => a.date.localeCompare(b.date));
    },

    async lyricsOrderSave(ctx, order) {
      const d = needDevice(ctx);
      needPerm(ctx, "telao");
      const r = orderSchema.safeParse(order);
      if (!r.success) fail(400, "Confira a data, o nome e os itens.");
      const { id, ...data } = r.data;
      return orderView(await upsertWithId("lyrics_orders", ctx, id, { ...data, byName: d.nickname }));
    },

    async lyricsOrderDelete(ctx, { id }) {
      needPerm(ctx, "telao");
      const d = await store.getDoc(String(id ?? ""));
      if (d?.col === "lyrics_orders") {
        await store.deleteDoc(d.id);
        await store.addChange(["lyrics_orders"]);
      }
      return true;
    },
  });

  // ------------------------------------------------------------------ auxiliares do check-in

  /** O código que vai no QR (muda a cada 30 s, ou fixo para imprimir). */
  async function checkinTokenFor(c, fixed) {
    const t = now();
    const rotate = c.data.rotate && !fixed;
    const win = rotate ? String(Math.floor(t / CHECKIN_WINDOW)) : "F";
    const token = `base21:checkin:${c.id}:${win}:${await sign(c.id, win)}`;
    return {
      token, rotate, status: codeStatus(c), serverNow: t,
      nextAt: rotate ? (Math.floor(t / CHECKIN_WINDOW) + 1) * CHECKIN_WINDOW : null,
      code: { id: c.id, ...c.data },
    };
  }

  // ------------------------------------------------------------------ auxiliares do ao vivo

  async function endLive(exceptId) {
    for (const m of await store.findDocs("live_moments", { limit: 5, order: "desc" })) {
      if (m.id !== exceptId && m.data.status === "live") await patch(m, { status: "ended", endedAt: now() });
    }
  }

  async function afterLiveResponse(ctx, doc) {
    const m = await store.getDoc(doc.ref);
    if (m?.data.kind === "quiz" && doc.data.option === m.data.correctIndex) {
      const d = ctx.device;
      const next = { ...d, profile: { ...d.profile, points: (d.profile.points ?? 0) + 10 } };
      await store.putDevice(next);
      ctx.device = next;
      await addPoints(d.id, "outro", m.id, 10, "Quiz ao vivo · acertou", `pts:quiz:${m.id}:${d.id}`);
    }
  }

  async function myDraws(ctx) {
    const draws = await store.findDocs("prayer_draws", { device: ctx.device.id, limit: 20, order: "desc" });
    const out = [];
    for (const dr of draws) {
      const m = await store.getDoc(dr.ref);
      if (m && (!m.data.revealAt || now() >= m.data.revealAt)) out.push(await drawViewFull(dr, m));
    }
    return out;
  }

  /** Pedido recebido, com o autor só depois de raspar na revelação. */
  async function drawViewFull(draw, m) {
    const letter = await store.getDoc(draw.data.letterId);
    const v = {
      id: draw.id, momentId: m.id, phase: m.data.phase, receivedAt: draw.created,
      text: letter?.data.text ?? "", scratchedAt: draw.data.scratchedAt ?? null, author: null, anonymous: false,
    };
    if (m.data.phase === "revelacao" && draw.data.scratchedAt && letter) {
      if (letter.data.revealName) {
        const a = await store.getDevice(letter.device);
        v.author = a ? { id: a.id, nickname: a.nickname, pg: a.profile?.pg ?? "", avatarColor: a.profile?.avatarColor ?? "#C8F169", avatarUrl: a.profile?.avatarUrl } : null;
      } else v.anonymous = true;
    }
    return v;
  }

  // a revelação de um sorteio específico (depois de raspar) usa a versão completa
  const scratchOp = ops.scratch;
  ops.scratch = async (ctx, args) => {
    await scratchOp(ctx, args);
    const draw = await store.getDoc(args.drawId);
    return drawViewFull(draw, await store.getDoc(draw.ref));
  };

  // ------------------------------------------------------------------ auxiliares do root

  async function startQuestion(g, index) {
    return patch(g, { status: "question", index, questionStartedAt: now() });
  }

  async function closeQuestion(g) {
    if (g.data.status !== "question") return g;
    const qid = `${g.id}:${g.data.index}`;
    const answered = new Set((await store.findDocs("root_answers", { ref: qid })).map((a) => a.device));
    for (const p of await store.findDocs("root_players", { ref: g.id })) {
      if (!answered.has(p.device) && p.data.streak) await patch(p, { streak: 0 });
    }
    return patch(g, { status: "result", closedAt: now() });
  }

  async function closeIfTimeUp(g) {
    if (g.data.status !== "question") return g;
    const q = g.data.questions[g.data.index];
    if (now() - g.data.questionStartedAt > q.timeLimit * 1000 + ANSWER_GRACE_MS) return closeQuestion(g);
    return g;
  }

  async function finishGame(g) {
    const players = (await store.findDocs("root_players", { ref: g.id })).sort((a, b) => b.data.score - a.data.score);
    for (const p of players.slice(0, 3)) {
      if (!p.data.score) continue;
      const dev = await store.getDevice(p.device);
      if (dev) await store.putDevice({ ...dev, profile: { ...dev.profile, rootPodiums: (dev.profile.rootPodiums ?? 0) + 1 } });
    }
    // Pontos do jogo no livro: pódio 150/120/100; os outros, a pontuação ÷ 100 (mínimo 10).
    const podium = [150, 120, 100];
    for (const [i, p] of players.entries()) {
      if (!p.data.score && i >= 3) continue;
      const pts = p.data.score && i < 3 ? podium[i] : Math.max(10, Math.round((p.data.score ?? 0) / 100));
      const label = i < 3 && p.data.score ? `Base Root · ${i + 1}º lugar` : "Base Root · participou";
      await addPoints(p.device, "base_root", g.id, pts, label, `pts:root:${g.id}:${p.device}`);
    }
    return patch(g, { status: "podium" });
  }

  async function gameView(g, ctx) {
    const { questions, ...rest } = g.data;
    const players = (await store.findDocs("root_players", { ref: g.id }))
      .map((p) => ({ device: p.device, nickname: p.data.nickname, score: p.data.score, streak: p.data.streak, bestStreak: p.data.bestStreak, correct: p.data.correct, joined: p.created }))
      .sort((a, b) => b.score - a.score || a.joined - b.joined);
    const out = { id: g.id, ...rest, total: questions.length, players, serverNow: now() };
    const q = questions[g.data.index];
    if (q) {
      const reveal = g.data.status !== "question";
      out.question = { text: q.text, type: q.type, options: q.options, image: q.image ?? null, timeLimit: q.timeLimit, pointsMode: q.pointsMode, correct: reveal ? q.correct : undefined };
      const answers = await store.findDocs("root_answers", { ref: `${g.id}:${g.data.index}` });
      out.answered = answers.length;
      if (reveal) {
        out.counts = q.options.map((_, i) => answers.filter((a) => a.data.choice === i).length);
        out.rightCount = answers.filter((a) => a.data.correct).length;
        const fastest = answers.filter((a) => a.data.correct).sort((a, b) => a.data.elapsedMs - b.data.elapsedMs)[0];
        out.fastest = fastest ? { nickname: players.find((p) => p.device === fastest.device)?.nickname ?? "", ms: fastest.data.elapsedMs } : null;
      }
      const mine = ctx.device ? answers.find((a) => a.device === ctx.device.id) : null;
      if (mine) out.myAnswer = reveal ? mine.data : { choice: mine.data.choice };
    }
    if (ctx.device) {
      const idx = players.findIndex((p) => p.device === ctx.device.id);
      out.me = idx >= 0 ? { ...players[idx], position: idx + 1 } : null;
    }
    return out;
  }

  // ------------------------------------------------------------------ dados iniciais

  /** Cria as tags padrão e os stories, se ainda não existirem. Roda toda vez que o servidor inicia. */
  async function ensureBasics() {
    const tags = await store.findDocs("tags", {});
    for (const t of DEFAULT_TAGS) {
      if (!tags.some((x) => x.data.key === t.key)) await insert("tags", "sistema", "", t);
    }
    tagCache = null;
    const meta = await store.findDocs("meta", {});
    // Fase 3: Coordenador e Professor ganham o check-in (uma vez; depois a Diretoria decide).
    if (!meta.some((m) => m.data.key === "perm_checkin")) {
      for (const t of await store.findDocs("tags", {})) {
        if (["coordenador", "professor"].includes(t.data.key) && !(t.data.perms ?? []).includes("checkin")) {
          await patch(t, { perms: [...(t.data.perms ?? []), "checkin"] });
        }
      }
      await insert("meta", "sistema", "", { key: "perm_checkin" });
      tagCache = null;
    }
    // Coordenador e Professor podem apagar publicações de qualquer pessoa (uma vez).
    if (!meta.some((m) => m.data.key === "perm_moderar")) {
      for (const t of await store.findDocs("tags", {})) {
        if (["coordenador", "professor"].includes(t.data.key) && !(t.data.perms ?? []).includes("moderar")) {
          await patch(t, { perms: [...(t.data.perms ?? []), "moderar"] });
        }
      }
      await insert("meta", "sistema", "", { key: "perm_moderar" });
      tagCache = null;
    }
    // Fase 4: Coordenador e Professor ganham o controle do telão (uma vez).
    if (!meta.some((m) => m.data.key === "perm_telao")) {
      for (const t of await store.findDocs("tags", {})) {
        if (["coordenador", "professor"].includes(t.data.key) && !(t.data.perms ?? []).includes("telao")) {
          await patch(t, { perms: [...(t.data.perms ?? []), "telao"] });
        }
      }
      await insert("meta", "sistema", "", { key: "perm_telao" });
      tagCache = null;
    }
    if (!meta.some((m) => m.data.key === "stories")) {
      for (const st of [
        { sort: 1, label: "Base 21", ini: "B", bg: "#C8F169", title: "BASE 21", text: "Sábado, 9h, Escola Sabatina. Traz um amigo!", href: "/sabado" },
        { sort: 2, label: "Lição", ini: "L", bg: "#9FD4B0", title: "LIÇÃO DA SEMANA", text: "Estude um pouquinho todo dia e chegue no sábado com tudo.", href: "/licao" },
        { sort: 3, label: "Missão", ini: "M", bg: "#BFC9BC", title: "MISSÃO", text: "[Projeto missionário da Base]", href: "" },
      ]) await insert("stories", "sistema", "", st);
      await insert("meta", "sistema", "", { key: "stories" });
    }
  }

  async function ensureSeed() {
    await ensureBasics();
    if ((await store.findDocs("events", { limit: 1 })).length) return false;
    const sys = "sistema";
    const events = [
      { title: "Classe da Base Jovem", kind: "sabado", kindLabel: "Escola Sabatina", weekday: 6, time: "9h", place: "Comunidade 21 · [SALA DA BASE]", color: "#C8F169", href: "/sabado", sort: 1 },
      { title: "Recepção do sábado", kind: "sabado", kindLabel: "Pôr do sol", weekday: 5, time: "18h", place: "[LOCAL]", color: "#F2EAD9", href: "", sort: 2 },
    ];
    for (const e of events) await insert("events", sys, "", e);
    await insert("posts", sys, "", {
      authorName: "Base 21", authorIni: "B", avatarColor: "#C8F169", pg: "Oficial", tag: "Aviso", bg: "#1F3A2B",
      overlay: "SÁBADO É\nDIA DE BASE", caption: "Traz um amigo que ainda não conhece a Base. Tem lugar pra todo mundo.", audience: "Toda a Base",
    });
    await insert("root_quizzes", sys, "", {
      title: "Quiz da lição [Nº]",
      questions: [
        { id: newId(), type: "quiz", text: "[PERGUNTA SOBRE A LIÇÃO]", options: ["[Opção A]", "[Opção B]", "[Opção C]", "[Opção D]"], correct: [1], timeLimit: 20, pointsMode: "normal", image: null },
        { id: newId(), type: "vf", text: "[AFIRMAÇÃO SOBRE A LIÇÃO]", options: ["Verdadeiro", "Falso"], correct: [0], timeLimit: 10, pointsMode: "normal", image: null },
      ],
    });
    return true;
  }

  return { ops, ensureSeed, context };

}


