/**
 * MOTOR DO BASE LYRICS: a fonte da verdade do que está no telão.
 * Roda no programa do notebook (Node, com SQLite) e no navegador (/lyrics/ao-vivo, com IndexedDB).
 *
 * Todo comando (teclado do operador, celular no Wi-Fi da igreja ou celular pela
 * internet) chega em `apply`: valida (zod), confere o papel, aplica (lyrics.js),
 * guarda e avisa todas as telas. Base Root, envelope, enquete e check-in
 * são do app da Base: o motor manda o comando para a nuvem e o telão mostra a tela do app.
 *
 * O que muda de um lugar para o outro vem de fora:
 *   store       guarda (getKv, setKv, list, put, remove, replaceCol, outbox*)
 *   secrets     guarda a conta (device) no programa; no navegador é a sessão do app
 *   screenKey   chave da sala no telão da nuvem
 *   prepareDeck baixa os slides (programa) ou só ajusta os endereços (navegador)
 *   lanUrl      endereço do Wi-Fi (só no programa)
 *   prepareVideo guarda o vídeo do fundo no disco (programa) ou só monta o endereço (navegador)
 */
import QRCode from "qrcode";
import { createCloud } from "./lyrics-cloud.js";
import { parseCommand, canRun, reduce, freshLiveState, liveSummary, ROOT_STATUS_TO_PHASE, nextRootPhase, CLOUD_KINDS, splitLyrics, songSchema } from "./lyrics.js";

export const EXAMPLE_SONG = {
  id: "firmesnabase001",
  type: "musica",
  title: "Firmes na Base",
  author: "Base Jovem · original",
  key: "G",
  parts: [
    { tag: "VERSO 1", text: "Quando o sábado amanhece\na gente volta pra casa" },
    { tag: "VERSO 1", text: "Cada história, cada prece\ncabe aqui na mesma sala" },
    { tag: "REFRÃO", text: "Firmes na Base, firmes na Palavra\num só caminho, uma só esperança" },
    { tag: "REFRÃO", text: "Firmes na Base, a fé que não se cala\nsomos família, somos aliança" },
    { tag: "VERSO 2", text: "Se a semana foi pesada\ne a estrada pareceu longa" },
    { tag: "VERSO 2", text: "Tem um lugar nessa jornada\nonde ninguém caminha só" },
    { tag: "PONTE", text: "Abre o livro, ergue a voz\no que Ele fez, faz em nós" },
    { tag: "REFRÃO", text: "Firmes na Base, firmes na Palavra\num só caminho, uma só esperança" },
    { tag: "FINAL", text: "Firmes na Base\nfirmes na Base" },
  ],
};

/** Inteiro aleatório em [min, max) (crypto do Node 20+ e do navegador). */
export function randomInt(min, max) {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return min + (a[0] % (max - min));
}
export const newId = () => {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 15 }, () => a[randomInt(0, a.length)]).join("");
};
export function newPinPair() {
  const op = String(randomInt(1000, 10000));
  let leader;
  do leader = String(randomInt(1000, 10000));
  while (leader === op);
  return { op, leader };
}

export async function createEngineCore({ store: db, apiUrl, appUrl, secrets, screenKey, prepareDeck, prepareVideo = async (u) => u, lanUrl = null, platform = "desktop", allowLogin = true, log = console.log }) {
  const listeners = new Set();
  const emit = () => {
    for (const fn of listeners) fn();
  };

  // ---------------------------------------------------------------- dados locais

  if (!db.getKv("seeded")) {
    db.put("songs", EXAMPLE_SONG, true);
    db.outboxAdd(`songSave:${EXAMPLE_SONG.id}`, "songSave", EXAMPLE_SONG);
    db.setKv("seeded", true);
  }
  // PINs de 4 números: operador (tudo) e líder (passar telas, soltar quiz e enquete).
  // Mudam a cada encontro (a cada dia): o PIN de sábado passado não vale mais.
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  let pins = db.getKv("pins");
  if (!pins || pins.day !== today()) {
    pins = { ...newPinPair(), day: today() };
    db.setKv("pins", pins);
  }
  function rotatePinsIfNewDay() {
    if (pins.day === today()) return false;
    pins = { ...newPinPair(), day: today() };
    db.setKv("pins", pins);
    if (loggedIn()) ensureRoom().catch(() => undefined);
    emit();
    return true;
  }

  let lib;
  function loadLib() {
    const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
    const decks = db.list("decks").map((d) => ({ ...d, count: d.slides.length }));
    lib = { songs: byId(db.list("songs")), orders: byId(db.list("orders")), decks: byId(decks), quizzes: byId(db.list("quizzes")) };
  }
  loadLib();

  let state = { ...freshLiveState(), ...db.getKv("state", {}) };
  let root = null; // resumo do Base Root vindo da nuvem
  let cloudContent = {}; // envelope, enquete e check-in vindos da nuvem
  let room = db.getKv("room"); // { id, code, name }
  let lastSyncAt = db.getKv("lastSyncAt");
  let lastOrderChange = db.getKv("lastOrderChange");
  let phones = 0;
  let lastError = "";
  // Vídeo do fundo: endereço que o telão toca (no programa, o arquivo no disco).
  let video = { url: null, src: null, loading: false };
  function resolveVideo() {
    const url = state.videoUrl ?? null;
    if (url === video.url) return;
    video = { url, src: null, loading: !!url };
    if (!url) return emit();
    prepareVideo(url, cloud)
      .then((src) => {
        if (video.url === url) video = { url, src, loading: false };
      })
      .catch((e) => {
        log("vídeo do fundo:", e.message);
        if (video.url === url) video = { url, src: null, loading: false };
      })
      .finally(emit);
  }

  // ---------------------------------------------------------------- nuvem

  const cloud = createCloud({
    apiUrl,
    secrets,
    log,
    onStatus: () => {
      emit();
      if (cloud.online) syncSoon();
    },
    onTopics: (topics) => {
      const has = (...t) => topics.includes("*") || t.some((x) => topics.includes(x));
      if (has("lyrics_cmds")) pullCmds();
      if (has("songs", "lyrics_orders", "presentations", "root_quizzes")) syncSoon();
      if (has("screens", "root_games", "root_players", "root_answers", "live_moments", "live_responses", "prayer_letters", "checkins", "checkin_codes")) refreshCloudView();
    },
  });

  const loggedIn = () => !!cloud.device;

  async function ensureRoom() {
    if (!loggedIn()) return null;
    await cloud.rpc("screenOpen", { key: screenKey });
    const r = await cloud.rpc("lyricsSetup", { key: screenKey, pinOp: pins.op, pinLeader: pins.leader, name: db.getKv("roomName", "Classe · Base Jovem") });
    room = { id: r.id, code: r.code, name: r.name };
    db.setKv("room", room);
    return room;
  }

  /** Comando para o telão da nuvem (o programa é o controle dele). */
  async function screenCmd(cmd, args = {}) {
    if (!room) await ensureRoom();
    if (!room) throw new Error("Entre na sua conta da liderança para usar a nuvem.");
    try {
      return await cloud.rpc("screenCmd", { id: room.id, cmd, ...args });
    } catch (e) {
      if (e.status === 409 && /Controlado/.test(e.message)) {
        await cloud.rpc("screenTake", { id: room.id });
        return cloud.rpc("screenCmd", { id: room.id, cmd, ...args });
      }
      if (e.status === 404) {
        await ensureRoom();
        return cloud.rpc("screenCmd", { id: room.id, cmd, ...args });
      }
      throw e;
    }
  }

  let syncing = null;
  let syncTimer = null;
  function syncSoon() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => sync().catch((e) => log("sincronização:", e.message)), 300);
  }

  /** Envia a fila (o que foi feito sem internet) e baixa letras, ordem, slides e quizzes. */
  async function sync() {
    if (!loggedIn() || !cloud.configured) return;
    if (syncing) return syncing;
    syncing = (async () => {
      for (const item of db.outbox()) {
        try {
          await cloud.rpc(item.op, item.args);
          db.outboxDone(item.id);
          if (item.op === "songSave") db.put("songs", db.list("songs").find((s) => s.id === item.args.id) ?? item.args, false);
        } catch (e) {
          if (e.status === 0) throw e; // sem internet: tenta depois
          db.outboxFail(item.id, e.message);
          if (e.status >= 400 && e.status < 500) db.outboxDone(item.id); // recusado pela nuvem: não adianta insistir
        }
      }
      if (!room) await ensureRoom();
      const libRemote = await cloud.rpc("lyricsLibrary");
      const oldOrders = JSON.stringify(db.list("orders").map(({ _dirty, ...o }) => o));
      db.replaceCol("songs", libRemote.songs);
      db.replaceCol("orders", libRemote.orders);
      db.replaceCol("quizzes", libRemote.quizzes);
      if (JSON.stringify(libRemote.orders) !== oldOrders) {
        lastOrderChange = Date.now();
        db.setKv("lastOrderChange", lastOrderChange);
      }
      // Slides: no programa, baixa as imagens (para projetar sem internet).
      const decks = [];
      for (const p of libRemote.presentations) {
        try {
          decks.push({ id: p.id, title: p.title, source: p.source, slides: await prepareDeck(p, cloud) });
        } catch (e) {
          log("slides não baixaram:", e.message);
        }
      }
      db.replaceCol("decks", decks);
      lastSyncAt = Date.now();
      db.setKv("lastSyncAt", lastSyncAt);
      loadLib();
      await pushMirror();
      emit();
    })();
    try {
      await syncing;
    } finally {
      syncing = null;
    }
  }

  let pulling = false;
  async function pullCmds() {
    if (pulling || !loggedIn() || !room) return;
    pulling = true;
    try {
      const list = await cloud.rpc("lyricsPull", { key: screenKey });
      for (const c of list) {
        const r = await apply(c.cmd, { role: c.role, name: c.by || "celular (internet)" });
        if (!r.ok) log("comando da nuvem recusado:", r.error);
      }
    } catch {
      /* sem internet */
    } finally {
      pulling = false;
    }
  }

  let mirrorTimer = null;
  async function pushMirror() {
    if (!loggedIn() || !room) return;
    clearTimeout(mirrorTimer);
    try {
      await cloud.rpc("lyricsPush", { key: screenKey, mirror: phoneView() });
    } catch {
      /* manda de novo quando voltar */
    }
  }
  const pushSoon = () => {
    clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(pushMirror, 60);
  };

  /** Lê da nuvem o que o telão do app está mostrando (Base Root, envelope, enquete, check-in). */
  let viewing = false;
  async function refreshCloudView() {
    if (viewing || !loggedIn() || !room) return;
    viewing = true;
    try {
      const v = await cloud.rpc("screenView", { key: screenKey });
      const c = v.content ?? {};
      let r = null;
      if (c.gameId) {
        const g = await cloud.rpc("rootGame", { id: c.gameId });
        const q = g.question;
        r = {
          gameId: g.id, code: g.code, title: g.title, quizId: null,
          phase: ROOT_STATUS_TO_PHASE[g.status] ?? g.status, index: g.index, total: g.total,
          players: g.players.length, answered: g.answered ?? 0, counts: g.counts ?? null, rightCount: g.rightCount ?? null,
          question: q ? { text: q.text, options: q.options, timeLimit: q.timeLimit } : null,
          top: g.players.slice(0, 5).map((p) => ({ nickname: p.nickname, score: p.score })),
        };
        const quiz = Object.values(lib.quizzes).find((x) => x.title === g.title);
        if (quiz) r.quizId = quiz.id;
      }
      const changed = JSON.stringify(r) !== JSON.stringify(root) || JSON.stringify(c) !== JSON.stringify(cloudContent);
      root = r;
      cloudContent = {
        mode: v.state.mode,
        poll: c.poll ? { question: c.poll.question, options: c.poll.options, counts: c.poll.counts, total: c.poll.total, status: c.poll.status } : null,
        envelope: c.envelope ? { title: c.envelope.title, phase: c.envelope.phase, letters: c.envelope.letters.length } : null,
        checkin: c.checkin ? { title: c.checkin.title ?? "", okCount: c.checkin.okCount } : null,
      };
      if (changed) {
        emit();
        pushSoon();
      }
    } catch {
      /* sem internet */
    } finally {
      viewing = false;
    }
  }

  // Batimento: busca comandos e marca o programa como ligado (a cada 4 s).
  const beat = setInterval(() => {
    rotatePinsIfNewDay();
    if (!video.src && !video.loading && state.videoUrl) {
      video.url = null; // tenta baixar de novo (a internet pode ter voltado)
      resolveVideo();
    }
    if (loggedIn() && room) pullCmds();
    if (state.kind === "root" || CLOUD_KINDS.includes(state.kind)) refreshCloudView();
  }, 4000);
  const syncEvery = setInterval(() => syncSoon(), 5 * 60_000);

  // ---------------------------------------------------------------- comandos

  async function runEffect(fx) {
    switch (fx.cloud) {
      case "start_quiz":
        await screenCmd("start_quiz", { quizId: fx.quizId });
        break;
      case "root_phase": {
        if (!root) throw new Error("Abra o lobby de um quiz primeiro.");
        // Confere a fase na nuvem agora (a pergunta fecha sozinha quando o tempo acaba ou todos respondem).
        const g = await cloud.rpc("rootGame", { id: root.gameId });
        const cur = ROOT_STATUS_TO_PHASE[g.status] ?? g.status;
        if (fx.phase === cur) return;
        const next = nextRootPhase(cur, g.index >= g.total - 1);
        if (fx.phase !== next) throw new Error("No Base Root o jogo só anda para a frente.");
        await screenCmd("next");
        break;
      }
      case "root_question": {
        if (!root) throw new Error("Abra o lobby de um quiz primeiro.");
        if (root.phase === "placar" && fx.index === root.index + 1) await screenCmd("next");
        else throw new Error("No Base Root as perguntas vão em ordem.");
        break;
      }
      case "end_quiz":
        await screenCmd("end_quiz");
        root = null;
        break;
      case "envelope_new":
        await screenCmd("envelope_new", { title: fx.title });
        break;
      case "next":
        await screenCmd("next");
        break;
      case "poll_new":
        await screenCmd("poll_new", { question: fx.question, options: fx.options });
        break;
      case "set_mode":
        await screenCmd("set_mode", { mode: fx.mode });
        break;
    }
  }

  /** Aplica um comando. source = { role: 'local' | 'operador' | 'lider', name } */
  async function apply(raw, source = { role: "local" }) {
    const p = parseCommand(raw);
    if (!p.ok) return { ok: false, error: p.error };
    const cmd = p.cmd;
    if (source.role !== "local" && !canRun(source.role, cmd.type)) return { ok: false, error: "Seu papel não pode fazer isso." };
    const r = reduce(state, cmd, lib);
    if (r.error) return { ok: false, error: r.error };
    if (r.effects.length) {
      if (!loggedIn()) return { ok: false, error: "Entre na conta da liderança para usar o Base Root, o envelope, a enquete e o check-in." };
      if (!cloud.online) return { ok: false, error: "Sem internet: Base Root, envelope, enquete e check-in precisam da nuvem. Letras e slides continuam." };
      try {
        for (const fx of r.effects) await runEffect(fx);
      } catch (e) {
        return { ok: false, error: e.message };
      }
    }
    // Voltou de uma tela da nuvem: o telão do app volta para a tela inicial.
    state = r.state;
    db.setKv("state", state);
    resolveVideo();
    emit();
    pushSoon();
    if (r.effects.length) refreshCloudView();
    return { ok: true };
  }

  // ---------------------------------------------------------------- ações do operador (só no notebook)

  const actions = {
    async login({ email, password }) {
      if (!allowLogin) throw new Error("No navegador, a conta é a do app da Base.");
      await cloud.login(String(email ?? "").trim(), String(password ?? ""));
      cloud.poke();
      await ensureRoom();
      await sync();
      return { nickname: cloud.device.nickname };
    },
    async logout() {
      if (!allowLogin) throw new Error("No navegador, a conta é a do app da Base.");
      await cloud.logout();
      room = null;
      db.setKv("room", null);
      emit();
      return true;
    },
    async sync() {
      await sync();
      return { lastSyncAt };
    },
    /** Salva uma música ou passagem aqui; sobe para a nuvem agora ou quando a internet voltar. */
    async songSave(song) {
      const parts = song.parts ?? splitLyrics(song.text ?? "");
      const r = songSchema.safeParse({ ...song, id: song.id || newId(), parts });
      if (!r.success) throw new Error("Confira o título e as telas.");
      const s = r.data;
      db.put("songs", s, true);
      db.outboxAdd(`songSave:${s.id}`, "songSave", s);
      loadLib();
      emit();
      sync().catch(() => undefined);
      return s;
    },
    async songDelete({ id }) {
      db.remove("songs", id);
      db.outboxAdd(`songDelete:${id}`, "songDelete", { id });
      loadLib();
      emit();
      sync().catch(() => undefined);
      return true;
    },
    async roomName({ name }) {
      db.setKv("roomName", String(name ?? "").slice(0, 40));
      if (loggedIn()) await ensureRoom().catch(() => undefined);
      emit();
      return true;
    },
    /** Sobe um vídeo de fundo para a nuvem (o celular também vê). Sem internet, fica só neste programa. */
    async uploadVideo({ bytes, mime }) {
      if (!loggedIn() || !cloud.online) return null;
      try {
        return await cloud.upload(bytes, mime);
      } catch (e) {
        log("vídeo não subiu:", e.message);
        return null;
      }
    },
    async newPins() {
      pins = { ...newPinPair(), day: today() };
      db.setKv("pins", pins);
      if (loggedIn()) await ensureRoom().catch(() => undefined);
      emit();
      return true;
    },
    async selectOrder({ id }) {
      state = { ...state, orderId: id || null, orderItemId: null };
      db.setKv("state", state);
      emit();
      pushSoon();
      return true;
    },
  };

  // ---------------------------------------------------------------- o que cada tela recebe

  let qrCache = {};
  async function qr(text) {
    qrCache[text] ??= await QRCode.toDataURL(text, { margin: 1, width: 240, color: { dark: "#07110B", light: "#F5F0E6" } });
    return qrCache[text];
  }

  function status() {
    return {
      online: cloud.online,
      configured: cloud.configured,
      loggedIn: loggedIn(),
      account: cloud.device?.nickname ?? null,
      lastSyncAt,
      lastOrderChange,
      outbox: db.outbox().length,
      room,
      phones,
      lanUrl,
      platform,
      cloudUrl: room && appUrl ? `${appUrl.replace(/\/$/, "")}/r/${room.code}` : null,
      lastError,
      videoSrc: video.src,
      videoLoading: video.loading,
    };
  }

  /** Para os celulares: o que está no ar e o que vem depois (sem PIN e sem respostas certas). */
  function phoneView() {
    return {
      ...liveSummary(state, lib),
      root,
      cloud: cloudContent,
      quizzes: Object.values(lib.quizzes).map((q) => ({ id: q.id, title: q.title, count: q.questions.length })),
      decks: Object.values(lib.decks).map((d) => ({ id: d.id, title: d.title, count: d.count })),
      roomName: room?.name ?? "",
      account: cloud.device?.nickname ?? null,
      online: cloud.online,
      at: Date.now(),
    };
  }

  /** Para as janelas do notebook: tudo, inclusive PINs e respostas certas. */
  async function snapshot() {
    const st = status();
    return {
      state,
      lib,
      root,
      cloud: cloudContent,
      status: { ...st, pins, screenKey, appUrl, qrLan: st.lanUrl ? await qr(st.lanUrl) : null, qrCloud: st.cloudUrl ? await qr(st.cloudUrl) : null },
    };
  }

  cloud.start();
  if (loggedIn()) syncSoon();
  resolveVideo();

  return {
    apply,
    actions,
    snapshot,
    phoneView,
    status,
    pins: () => pins,
    get state() {
      return state;
    },
    get lib() {
      return lib;
    },
    setPhones(n) {
      phones = n;
      emit();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    stop() {
      listeners.clear();
      clearTimeout(syncTimer);
      clearTimeout(mirrorTimer);
      clearInterval(beat);
      clearInterval(syncEvery);
      cloud.stop();
      db.close?.();
    },
  };
}
