/**
 * BASE LYRICS — protocolo e regras do programa de projeção.
 *
 * Roda em três lugares: no programa do notebook (lyrics/), no servidor da nuvem
 * (shared/core.js valida os comandos dos celulares) e no app (painel e controle).
 *
 * O programa do notebook é a fonte da verdade do que está no telão (liveState).
 * Todo comando (teclado, celular no Wi-Fi da igreja ou celular pela internet)
 * passa por `reduce`, que devolve o novo estado e, quando o comando é da nuvem
 * (Base Root, envelope, enquete, check-in), os efeitos para o programa executar.
 */
import { z } from "zod";

// ---------------------------------------------------------------- partes da música

/** Partes da música e a cor de cada uma (A lime, B coral, C céu, D violeta do app). */
export const PART_TAGS = ["VERSO", "REFRÃO", "PONTE", "FINAL"];
const PART_COLORS = [
  [/^(VERSO|ESTROFE)/, "#5BC0EB"],
  [/^(REFR[AÃ]O|CORO|PR[EÉ]-REFR[AÃ]O)/, "#C6F432"],
  [/^PONTE/, "#B69CFF"],
  [/^(FINAL|FIM|OUTRO)/, "#FF7A59"],
];
export function partColor(tag) {
  const t = String(tag ?? "").toUpperCase();
  return PART_COLORS.find(([re]) => re.test(t))?.[1] ?? "#F5F0E6";
}

const HEADER_RE = /^\s*\[?\s*(verso|estrofe|refr[aã]o|coro|pr[eé]-refr[aã]o|ponte|final|fim)\s*(\d*)\s*\]?\s*:?\s*$/i;

/**
 * Divide a letra colada em telas: uma tela por bloco (linha em branco separa).
 * Uma linha sozinha como "[Refrão]" ou "Ponte:" no começo do bloco vira a parte.
 * Blocos sem parte: os que se repetem viram REFRÃO; os outros, VERSO 1, VERSO 2...
 */
export function splitLyrics(text) {
  const blocks = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length);
  const parts = blocks.map((lines) => {
    const m = HEADER_RE.exec(lines[0]);
    if (m && lines.length > 1) {
      const base = m[1].toUpperCase().replace("REFRAO", "REFRÃO").replace("PRE-", "PRÉ-");
      return { tag: (base + (m[2] ? ` ${m[2]}` : "")).trim(), text: lines.slice(1).join("\n") };
    }
    return { tag: "", text: lines.join("\n") };
  });
  const seen = new Map();
  for (const p of parts) seen.set(p.text, (seen.get(p.text) ?? 0) + 1);
  // Versos seguidos (entre refrões) ganham o mesmo número: VERSO 1, VERSO 1, REFRÃO, VERSO 2...
  let n = 0;
  let prevWasVerse = false;
  for (const p of parts) {
    if (!p.tag) {
      if (seen.get(p.text) > 1) p.tag = "REFRÃO";
      else {
        if (!prevWasVerse) n++;
        p.tag = `VERSO ${n}`;
        prevWasVerse = true;
        continue;
      }
    }
    prevWasVerse = false;
  }
  return parts.slice(0, 80).map((p) => ({ tag: p.tag.slice(0, 20), text: p.text.slice(0, 600) }));
}

/** Junta as telas de volta num texto para editar (com a parte como cabeçalho). */
export function joinLyrics(parts) {
  return (parts ?? []).map((p) => (p.tag ? `[${p.tag}]\n${p.text}` : p.text)).join("\n\n");
}

// ---------------------------------------------------------------- telão

/**
 * Fundos do telão. `anim` = vídeo gerado na hora (canvas, sem baixar nada).
 * "video" = o vídeo que a liderança subiu (MP4/WebM, em loop e sem som).
 */
export const BACKGROUNDS = [
  { id: "verde", name: "Verde Base", css: "radial-gradient(120% 90% at 30% 10%, #24533C, #07110B 70%)" },
  { id: "preto", name: "Preto", css: "#000000" },
  { id: "noite", name: "Noite", css: "linear-gradient(160deg, #1B2A44, #07110B)" },
  { id: "particulas", name: "Vídeo · Partículas", css: "radial-gradient(100% 80% at 50% 40%, #3A2A66, #0B0714 75%)", anim: "particulas" },
  { id: "ondas", name: "Vídeo · Ondas", css: "linear-gradient(160deg, #B5532F, #3A1208)", anim: "ondas" },
  { id: "luzes", name: "Vídeo · Luzes", css: "radial-gradient(90% 90% at 70% 30%, #3E5A12, #07110B 70%)", anim: "luzes" },
  { id: "ceu", name: "Vídeo · Céu", css: "linear-gradient(180deg, #0B1A33, #1B2A44 60%, #2B3B5C)", anim: "ceu" },
  { id: "video", name: "Seu vídeo", css: "#000000", video: true },
];
/** Escurecer fundo: camada preta por cima do vídeo/imagem (padrão 40 %). */
export const DIM_LEVELS = [0, 20, 40, 60, 80];
/** Vídeo do fundo: guardado na nuvem (/api/files/...) ou só neste programa (local:...). */
export const VIDEO_URL_RE = /^(\/api\/files\/[a-z0-9]{15}|local:[a-z0-9]{15}\.(mp4|webm))$/;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const SCREEN_MODES = ["text", "black", "logo", "clear"];
/** O que pode estar no telão. Os quatro últimos vêm da nuvem (telas do app). */
export const LIVE_KINDS = ["lyrics", "slides", "aviso", "root", "envelope", "enquete", "checkin"];
export const CLOUD_KINDS = ["root", "envelope", "enquete", "checkin"];
export const ROOT_PHASES = ["lobby", "pergunta", "resultado", "placar", "podio"];
/** Fase do Base Root no app (shared/core.js) -> nome no Base Lyrics. */
export const ROOT_STATUS_TO_PHASE = { lobby: "lobby", question: "pergunta", result: "resultado", leaderboard: "placar", podium: "podio" };
export const ORDER_KINDS = ["musica", "biblia", "slides", "root", "envelope", "enquete", "aviso"];

export function freshLiveState() {
  return {
    rev: 0,
    kind: "lyrics",
    songId: null,
    index: 0,
    deckId: null,
    slide: 0,
    aviso: "",
    screen: "logo",
    bg: "verde",
    dim: 40,
    videoUrl: null,
    fontSize: 3,
    orderId: null,
    orderItemId: null,
  };
}

// ---------------------------------------------------------------- protocolo

const id = z.string().min(1).max(60);
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lyrics.go"), songId: id, index: z.number().int().min(0).max(199) }),
  z.object({ type: z.literal("lyrics.next") }),
  z.object({ type: z.literal("lyrics.prev") }),
  z.object({ type: z.literal("screen.mode"), mode: z.enum(["text", "black", "logo", "clear"]) }),
  z.object({ type: z.literal("screen.bg"), id: z.string().max(20) }),
  z.object({ type: z.literal("screen.dim"), level: z.union([z.literal(0), z.literal(20), z.literal(40), z.literal(60), z.literal(80)]) }),
  z.object({ type: z.literal("screen.video"), url: z.string().max(60).regex(VIDEO_URL_RE) }),
  z.object({ type: z.literal("screen.fontSize"), size: z.number().int().min(1).max(5) }),
  z.object({ type: z.literal("order.goto"), itemId: id }),
  z.object({ type: z.literal("root.open"), quizId: id }),
  z.object({ type: z.literal("root.phase"), phase: z.enum(["lobby", "pergunta", "resultado", "placar", "podio"]) }),
  z.object({ type: z.literal("root.question"), index: z.number().int().min(0).max(199) }),
  z.object({ type: z.literal("root.end") }),
  z.object({ type: z.literal("slides.go"), deckId: id, index: z.number().int().min(0).max(199) }),
  z.object({ type: z.literal("aviso.show"), text: z.string().max(200) }),
  z.object({ type: z.literal("envelope.open"), title: z.string().max(80).optional() }),
  z.object({ type: z.literal("envelope.next") }),
  z.object({ type: z.literal("poll.show"), question: z.string().max(140), options: z.array(z.string().max(60)).min(2).max(4) }),
  z.object({ type: z.literal("checkin.show") }),
  z.object({ type: z.literal("cloud.back") }),
]);

export const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("state"), liveState: z.record(z.any()) }),
  z.object({ type: z.literal("root.players"), count: z.number().int().min(0) }),
  z.object({ type: z.literal("root.answers"), questionIndex: z.number().int(), counts: z.array(z.number().int()).length(4), total: z.number().int() }),
  z.object({ type: z.literal("sync.status"), online: z.boolean(), lastSyncAt: z.number().nullable() }),
]);

/** Valida um comando. Devolve { ok: true, cmd } ou { ok: false, error }. */
export function parseCommand(raw) {
  const r = commandSchema.safeParse(raw);
  if (r.success) return { ok: true, cmd: r.data };
  return { ok: false, error: "Comando inválido." };
}

/** Papéis dos controles: o líder só passa telas e solta quiz e enquete. */
export const ROLES = ["operador", "lider"];
const LEADER_CMDS = new Set(["lyrics.go", "lyrics.next", "lyrics.prev", "slides.go", "root.open", "root.phase", "root.question", "root.end", "cloud.back", "poll.show"]);
export function canRun(role, type) {
  if (role === "operador") return true;
  if (role === "lider") return LEADER_CMDS.has(type);
  return false;
}

/** Teclado do operador -> comando. Devolve null para teclas sem atalho. */
export function keyToCommand(key, state, lib) {
  if (key === "ArrowRight" || key === "PageDown" || key === " ") return { type: "lyrics.next" };
  if (key === "ArrowLeft" || key === "PageUp") return { type: "lyrics.prev" };
  if (key === "b" || key === "B") return { type: "screen.mode", mode: "black" };
  if (key === "l" || key === "L") return { type: "screen.mode", mode: "logo" };
  if (key === "Escape") return { type: "screen.mode", mode: "clear" };
  if (/^[1-9]$/.test(key)) {
    const index = Number(key) - 1;
    if (state.kind === "slides" && state.deckId) return { type: "slides.go", deckId: state.deckId, index };
    if (state.songId && lib?.songs?.[state.songId]) return { type: "lyrics.go", songId: state.songId, index };
  }
  return null;
}

// ---------------------------------------------------------------- regras

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/**
 * Aplica um comando ao estado do telão.
 * lib = { songs: {id: {parts}}, decks: {id: {count}}, orders: {id: {items}}, quizzes: {id: {...}} }
 * Devolve { state, effects, error }. `effects` são os comandos que o programa
 * leva para a nuvem (Base Root, envelope, enquete, check-in).
 */
export function reduce(state, cmd, lib = {}) {
  const s = { ...state };
  const effects = [];
  const songs = lib.songs ?? {};
  const decks = lib.decks ?? {};
  const err = (error) => ({ state, effects: [], error });
  const showText = () => {
    if (s.screen !== "text") s.screen = "text";
  };

  switch (cmd.type) {
    case "lyrics.go": {
      const song = songs[cmd.songId];
      if (!song) return err("Música não encontrada.");
      s.kind = "lyrics";
      s.songId = cmd.songId;
      s.index = clamp(cmd.index, 0, Math.max(0, song.parts.length - 1));
      showText();
      break;
    }
    case "lyrics.next":
    case "lyrics.prev": {
      const dir = cmd.type === "lyrics.next" ? 1 : -1;
      if (s.kind === "slides") {
        const deck = decks[s.deckId];
        if (!deck) return err("Escolha os slides primeiro.");
        s.slide = clamp(s.slide + dir, 0, Math.max(0, deck.count - 1));
      } else if (s.kind === "lyrics") {
        const song = songs[s.songId];
        if (!song) return err("Escolha uma música primeiro.");
        // Com a tela limpa/preta/logo, "próxima" volta a mostrar a letra na tela atual.
        if (s.screen !== "text") s.screen = "text";
        else s.index = clamp(s.index + dir, 0, Math.max(0, song.parts.length - 1));
      } else return err("Este modo não tem telas para passar.");
      break;
    }
    case "slides.go": {
      const deck = decks[cmd.deckId];
      if (!deck) return err("Slides não encontrados.");
      s.kind = "slides";
      s.deckId = cmd.deckId;
      s.slide = clamp(cmd.index, 0, Math.max(0, deck.count - 1));
      showText();
      break;
    }
    case "screen.mode":
      // Apertar de novo o mesmo botão (B, L, Esc) volta para o texto.
      s.screen = cmd.mode !== "text" && s.screen === cmd.mode ? "text" : cmd.mode;
      break;
    case "screen.bg":
      if (!BACKGROUNDS.some((b) => b.id === cmd.id)) return err("Fundo inválido.");
      if (cmd.id === "video" && !s.videoUrl) return err("Suba um vídeo primeiro.");
      s.bg = cmd.id;
      break;
    case "screen.dim":
      s.dim = cmd.level;
      break;
    case "screen.video":
      s.videoUrl = cmd.url;
      s.bg = "video";
      break;
    case "screen.fontSize":
      s.fontSize = clamp(cmd.size, 1, 5);
      break;
    case "aviso.show":
      s.kind = "aviso";
      s.aviso = cmd.text.trim();
      showText();
      break;
    case "order.goto": {
      const order = lib.orders?.[s.orderId] ?? Object.values(lib.orders ?? {}).find((o) => o.items.some((i) => i.id === cmd.itemId));
      const item = order?.items.find((i) => i.id === cmd.itemId);
      if (!item) return err("Item não está na ordem do sábado.");
      s.orderId = order.id;
      s.orderItemId = item.id;
      if ((item.kind === "musica" || item.kind === "biblia") && songs[item.refId]) {
        s.kind = "lyrics";
        s.songId = item.refId;
        s.index = 0;
      } else if (item.kind === "slides" && decks[item.refId]) {
        s.kind = "slides";
        s.deckId = item.refId;
        s.slide = 0;
      } else if (item.kind === "aviso") {
        s.kind = "aviso";
        s.aviso = String(item.text || item.title || "").slice(0, 200);
      }
      // Base Root, envelope e enquete: só marca o item; o operador solta na aba certa.
      break;
    }
    case "root.open":
      effects.push({ cloud: "start_quiz", quizId: cmd.quizId });
      s.kind = "root";
      showText();
      break;
    case "root.phase":
      effects.push({ cloud: "root_phase", phase: cmd.phase });
      s.kind = "root";
      showText();
      break;
    case "root.question":
      effects.push({ cloud: "root_question", index: cmd.index });
      s.kind = "root";
      break;
    case "root.end":
      effects.push({ cloud: "end_quiz" });
      if (s.kind === "root") s.kind = "lyrics";
      break;
    case "envelope.open":
      effects.push({ cloud: "envelope_new", title: cmd.title ?? "Envelope de oração" });
      s.kind = "envelope";
      showText();
      break;
    case "envelope.next":
      effects.push({ cloud: "next" });
      s.kind = "envelope";
      break;
    case "poll.show":
      effects.push({ cloud: "poll_new", question: cmd.question, options: cmd.options });
      s.kind = "enquete";
      showText();
      break;
    case "checkin.show":
      effects.push({ cloud: "set_mode", mode: "checkin" });
      s.kind = "checkin";
      showText();
      break;
    case "cloud.back":
      // Volta das telas da nuvem para as letras (ou slides) sem encerrar nada.
      s.kind = s.deckId && state.kind === "slides" ? "slides" : "lyrics";
      break;
    default:
      return err("Comando desconhecido.");
  }
  s.rev = (state.rev ?? 0) + 1;
  return { state: s, effects, error: null };
}

/**
 * Próxima fase do Base Root (o jogo do app só anda para a frente).
 * Devolve a fase seguinte a partir da atual, ou null se a pedida não é a próxima.
 */
export function nextRootPhase(current, isLastQuestion) {
  const flow = { lobby: "pergunta", pergunta: "resultado", resultado: "placar", placar: isLastQuestion ? "podio" : "pergunta", podio: "fim" };
  return flow[current] ?? null;
}

/** Texto do botão principal do Base Root no operador. */
export function rootActionLabel(phase, isLastQuestion) {
  return { lobby: "Começar quiz", pergunta: "Mostrar resultado", resultado: "Ver placar", placar: isLastQuestion ? "Ver pódio" : "Próxima pergunta", podio: "Encerrar quiz" }[phase] ?? "Abrir lobby no telão";
}

/** Resumo do estado para os celulares (o que está no ar e o que vem depois). */
export function liveSummary(state, lib = {}) {
  const song = state.songId ? lib.songs?.[state.songId] : null;
  const deck = state.deckId ? lib.decks?.[state.deckId] : null;
  const parts = song?.parts ?? [];
  const order = state.orderId ? lib.orders?.[state.orderId] : null;
  return {
    ...state,
    songTitle: song?.title ?? "",
    parts: state.kind === "lyrics" ? parts.map((p) => ({ tag: p.tag, text: p.text })) : [],
    current: state.kind === "lyrics" ? parts[state.index] ?? null : null,
    next: state.kind === "lyrics" ? parts[state.index + 1] ?? null : null,
    deckTitle: deck?.title ?? "",
    slideCount: deck?.count ?? 0,
    order: order ? { id: order.id, title: order.title, items: order.items.map((i) => ({ id: i.id, kind: i.kind, title: i.title })) } : null,
    songs: Object.values(lib.songs ?? {}).slice(0, 200).map((x) => ({ id: x.id, title: x.title, type: x.type ?? "musica", count: x.parts.length })),
  };
}

/** Confere o formato de uma música antes de salvar. */
export const songSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{15}$/).optional(),
  type: z.enum(["musica", "biblia"]).default("musica"),
  title: z.string().trim().min(1).max(80),
  author: z.string().trim().max(80).default(""),
  key: z.string().trim().max(8).default(""),
  parts: z.array(z.object({ tag: z.string().trim().max(20), text: z.string().trim().min(1).max(600) })).min(1).max(80),
});

export const orderSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{15}$/).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().trim().min(1).max(60),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(20),
        kind: z.enum(["musica", "biblia", "slides", "root", "envelope", "enquete", "aviso"]),
        title: z.string().trim().min(1).max(80),
        refId: z.string().max(60).default(""),
        text: z.string().max(200).default(""),
      }),
    )
    .max(40),
});
