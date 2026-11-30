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

export const MAX_ROOT_PLAYERS = 200;
const ROOT_POINTS = { normal: 1000, dobro: 2000, sem: 0 };
const ANSWER_GRACE_MS = 600; // tolerância de rede para a resposta que chega no último instante

/** @typedef {{ id: string, col: string, device: string, ref: string, uniq: string|null, data: any, created: number, updated: number }} Doc */

/** Coleções que os aparelhos acessam pelas operações genéricas (list/create/update/remove). */
const COLS = {
  posts: { read: "all", create: "any", edit: "owner" },
  amens: { read: "all", create: "any", edit: "owner", uniq: true },
  comments: { read: "all", create: "any", edit: "owner" },
  saves: { read: "own", create: "any", edit: "owner", uniq: true },
  post_votes: { read: "all", create: "any", edit: "none", uniq: true },
  events: { read: "all", create: "coord", edit: "coord" },
  event_going: { read: "all", create: "any", edit: "owner", uniq: true },
  answers: { read: "answers", create: "any", edit: "owner", uniq: true },
  prayers: { read: "all", create: "any", edit: "owner", anonymous: true },
  prayer_praying: { read: "all", create: "any", edit: "owner", uniq: true },
  pgs: { read: "all", create: "coord", edit: "coord" },
  pg_polls: { read: "all", create: "coord", edit: "coord" },
  pg_poll_votes: { read: "all", create: "any", edit: "owner", uniq: true },
  pg_messages: { read: "all", create: "any", edit: "owner" },
  notifications: { read: "notifications", create: "any", edit: "none" },
  live_responses: { read: "all", create: "any", edit: "none", uniq: true },
  root_quizzes: { read: "all", create: "coord", edit: "coord" },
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
 * @param {{ coordPin?: string, now?: () => number }} opts
 */
export function createCore(store, opts = {}) {
  const now = opts.now ?? (() => Date.now());

  // ------------------------------------------------------------------ apoio
  const isCoord = (ctx) => !!ctx.coord;
  const needDevice = (ctx) => ctx.device || fail(401, "Aparelho não identificado.");
  const needCoord = (ctx) => isCoord(ctx) || fail(403, "Só o coordenador pode fazer isso.");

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

  const ops = {
    /** Registra este aparelho (primeira abertura). */
    async register(ctx, { id, keyHash, nickname, pg }) {
      if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) fail(400, "deviceId inválido.");
      const name = clip(nickname, 30).trim();
      if (!name) fail(400, "Escolha um apelido.");
      const existing = await store.getDevice(id);
      if (existing) {
        if (existing.keyHash !== keyHash) fail(403, "Aparelho já registrado.");
        return publicDevice(existing);
      }
      const t = now();
      const colors = ["#C8F169", "#9FD4B0", "#E6C99A", "#F2EAD9", "#BFC9BC"];
      const dev = {
        id, keyHash, nickname: name, created: t, lastSeen: t,
        profile: {
          pg: clip(pg, 40), bio: "Jovem da Base.", avatarColor: colors[Math.floor(Math.random() * colors.length)],
          lessonDays: 0, studyStreak: 0, saturdays: 0, prayers: 0, points: 0, invites: 0,
          verseMemorized: false, rootPodiums: 0, studyDone: [], storiesSeen: [], readNotifs: [],
        },
      };
      await store.putDevice(dev);
      return publicDevice(dev);
    },

    async me(ctx) {
      const d = needDevice(ctx);
      return publicDevice(d);
    },

    /** Atualiza o perfil. `set` troca campos; `inc` soma números. */
    async patchMe(ctx, { nickname, set = {}, inc = {} }) {
      const d = needDevice(ctx);
      const allowed = ["pg", "bio", "avatarColor", "avatarUrl", "coverUrl", "lastCheckin", "verseMemorized", "studyDone", "storiesSeen", "readNotifs", "myStory", "lessonDays", "studyStreak", "prayers"];
      const counters = ["lessonDays", "studyStreak", "saturdays", "prayers", "points", "invites"];
      const profile = { ...d.profile };
      for (const [k, v] of Object.entries(set)) if (allowed.includes(k)) profile[k] = v;
      for (const [k, v] of Object.entries(inc)) if (counters.includes(k) && Number.isFinite(v) && Math.abs(v) <= 10) profile[k] = Math.max(0, (profile[k] ?? 0) + v);
      const next = { ...d, profile, nickname: nickname !== undefined ? clip(nickname, 30).trim() || d.nickname : d.nickname };
      await store.putDevice(next);
      ctx.device = next;
      return publicDevice(next);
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

    // ---------------------------------------------------------------- genéricas

    async list(ctx, { col, ref, refs, mine, limit, order }) {
      needDevice(ctx);
      return list(ctx, col, { ref, refs, device: mine ? ctx.device.id : undefined, limit: Math.min(limit ?? 500, 500), order });
    },

    async create(ctx, { col, ref = "", data = {} }) {
      const d = needDevice(ctx);
      const rule = COLS[col] ?? fail(404, "Coleção desconhecida.");
      if (rule.create === "coord") needCoord(ctx);
      if (rule.create !== "any" && rule.create !== "coord") fail(403, "Não permitido.");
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
      if (rule.edit === "coord") needCoord(ctx);
      else if (rule.edit === "owner") doc.device === d.id || fail(403, "Não é seu.");
      else fail(403, "Não permitido.");
      return view(await patch(doc, data), ctx);
    },

    async remove(ctx, { col, id }) {
      const d = needDevice(ctx);
      const rule = COLS[col] ?? fail(404, "Coleção desconhecida.");
      const doc = await store.getDoc(id);
      if (!doc || doc.col !== col) return true;
      if (rule.edit === "coord") needCoord(ctx);
      else if (rule.edit === "owner") doc.device === d.id || fail(403, "Não é seu.");
      else fail(403, "Não permitido.");
      await store.deleteDoc(id);
      await store.addChange([col]);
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
      return { posts, amens, comments, votes, saves };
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

    async pg(ctx, { pg }) {
      needDevice(ctx);
      const pgs = (await list(ctx, "pgs", {})).sort((a, b) => (a.data.sort ?? 0) - (b.data.sort ?? 0));
      const cur = pgs.find((p) => p.data.name === pg) ?? pgs[0];
      if (!cur) return { pgs, polls: [], votes: [], messages: [] };
      const polls = await list(ctx, "pg_polls", { ref: cur.id });
      const [votes, messages] = await Promise.all([
        list(ctx, "pg_poll_votes", { refs: polls.map((p) => p.id) }),
        list(ctx, "pg_messages", { ref: cur.id, limit: 200, order: "desc" }),
      ]);
      return { pgs, polls, votes, messages };
    },

    /** Lista pública de PGs (tela de boas-vindas, antes de o aparelho existir). */
    async pgNames() {
      const pgs = await store.findDocs("pgs", {});
      return pgs.sort((a, b) => (a.data.sort ?? 0) - (b.data.sort ?? 0)).map((p) => p.data.name);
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
        };
        const mine = ctx.device ? draws.find((d) => d.device === ctx.device.id) : null;
        if (mine) out.prayer.draw = await drawViewFull(mine, m);
        if (isCoord(ctx)) out.prayer.list = letters.map((l) => ({ id: l.id, text: l.data.text, hidden: !!l.data.hidden }));
      }
      return out;
    },

    async liveLaunch(ctx, { kind, question, options = [], correctIndex = 0, pinTop = true, showResults = true }) {
      const d = needDevice(ctx);
      needCoord(ctx);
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
      needCoord(ctx);
      const m = await store.getDoc(id);
      if (m && m.col === "live_moments") await patch(m, { status: "ended", endedAt: now() });
      return true;
    },

    /** Reabre um momento salvo (ex.: o envelope no sábado seguinte). */
    async liveReopen(ctx, { id }) {
      needCoord(ctx);
      const m = (await store.getDoc(id)) ?? fail(404, "Momento não encontrado.");
      if (m.col !== "live_moments") fail(404, "Momento não encontrado.");
      await endLive(id);
      await patch(m, { status: "live", reopenedAt: now() });
      return { id: m.id };
    },

    async liveHistory(ctx) {
      needCoord(ctx);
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
      needCoord(ctx);
      const l = (await store.getDoc(id)) ?? fail(404, "Pedido não encontrado.");
      const m = await store.getDoc(l.ref);
      if (m?.data.phase !== "coleta") fail(409, "O sorteio já foi feito.");
      await patch(l, { hidden: !!hidden });
      return true;
    },

    /** Próxima fase do envelope: coleta -> sorteio -> revelacao. */
    async prayerPhase(ctx, { momentId, phase }) {
      needCoord(ctx);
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
        await patch(m, { phase: "sorteio", drawnAt: now() });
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
      needCoord(ctx);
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
      const game = await insert("root_games", d.id, quiz.id, {
        title: quiz.data.title || "Quiz da Base", code, status: "lobby", index: -1, questionStartedAt: null, questions,
      });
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
      needCoord(ctx);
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

    // ---------------------------------------------------------------- tempo real

    async sync(ctx, { after = 0 }) {
      return store.changesAfter(after);
    },
  };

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
    }
  }

  async function myDraws(ctx) {
    const draws = await store.findDocs("prayer_draws", { device: ctx.device.id, limit: 20, order: "desc" });
    const out = [];
    for (const dr of draws) {
      const m = await store.getDoc(dr.ref);
      if (m) out.push(await drawViewFull(dr, m));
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

  async function ensureSeed() {
    if ((await store.findDocs("events", { limit: 1 })).length) return false;
    const sys = "sistema";
    const pg = async (name, sort, next, nextPlace) => insert("pgs", sys, "", { name, leader: "[NOME]", next, nextPlace, sort });
    const norte = await pg("PG Norte", 1, "Quarta, 20h", "na casa da Ju · tema: [TEMA]");
    await pg("PG Sul", 2, "[DIA], [HORA]", "[LOCAL]");
    await pg("PG Leste", 3, "[DIA], [HORA]", "[LOCAL]");
    await insert("pg_polls", sys, norte.id, { question: "Lanche de quarta: quem traz o quê?", options: ["Refri", "Salgado", "Bolo"] });
    const events = [
      { title: "Classe da Base Jovem", kind: "sabado", kindLabel: "Escola Sabatina", weekday: 6, time: "9h", place: "Comunidade 21 · [SALA DA BASE]", color: "#C8F169", href: "/sabado", sort: 1 },
      { title: "PG Norte", kind: "pg", kindLabel: "PG", weekday: 3, time: "20h", place: "Casa da Ju · [BAIRRO]", color: "#9FD4B0", href: "/pg", sort: 2 },
      { title: "Resenha + Futebol", kind: "evento", kindLabel: "Evento", weekday: 0, time: "16h", place: "[QUADRA]", color: "#E6C99A", href: "", sort: 3 },
      { title: "Recepção do sábado", kind: "sabado", kindLabel: "Pôr do sol", weekday: 5, time: "18h", place: "[LOCAL]", color: "#F2EAD9", href: "", sort: 4 },
    ];
    for (const e of events) await insert("events", sys, "", e);
    await insert("posts", sys, "", {
      authorName: "Base 21", authorIni: "B", avatarColor: "#C8F169", pg: "Oficial", tag: "Aviso", bg: "#1F3A2B",
      overlay: "SÁBADO É\nDIA DE BASE", caption: "Traz um amigo que ainda não conhece a Base. Tem lugar pra todo mundo.", audience: "Toda a Base",
    });
    await insert("notifications", sys, "", { who: "Base Jovem", text: "Escola Sabatina sábado às 9h. Te vejo lá?", icon: "agenda", color: "#C8F169", href: "/sabado" });
    await insert("root_quizzes", sys, "", {
      title: "Quiz da lição [Nº]",
      questions: [
        { id: newId(), type: "quiz", text: "[PERGUNTA SOBRE A LIÇÃO]", options: ["[Opção A]", "[Opção B]", "[Opção C]", "[Opção D]"], correct: [1], timeLimit: 20, pointsMode: "normal", image: null },
        { id: newId(), type: "vf", text: "[AFIRMAÇÃO SOBRE A LIÇÃO]", options: ["Verdadeiro", "Falso"], correct: [0], timeLimit: 10, pointsMode: "normal", image: null },
      ],
    });
    return true;
  }

  return { ops, ensureSeed };
}

/** Nomes das operações que só o coordenador usa (o servidor exige o PIN). */
export const COORD_OPS = ["liveLaunch", "liveEnd", "liveReopen", "liveHistory", "letterHide", "prayerPhase", "rootStart", "rootAdvance"];
