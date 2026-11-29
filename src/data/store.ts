/**
 * CAMADA DE DADOS DO APP
 *
 * Todas as telas leem e alteram os dados só por aqui. Hoje tudo fica no
 * localStorage do navegador e as abas abertas se avisam pelo BroadcastChannel
 * (com o evento `storage` como alternativa).
 *
 * Para trocar por uma API ou pelo Supabase depois, basta reescrever este
 * arquivo mantendo os nomes das funções exportadas. As telas não mudam.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import type {
  AppState, LessonDayKey, LiveKind, LiveMoment, LiveResponse, Post, PostTag, User,
} from "../types";
import { createSeed, JOVENS_DE_EXEMPLO, ME } from "./seed";
import { licao } from "./licao";
import { initials, isoDate, uid } from "../utils";

const KEY = "base21:estado";
const VERSION = 1;
const CHANNEL = "base21";

// ---------------------------------------------------------------- núcleo

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed.version === VERSION) return parsed;
    }
  } catch {
    /* dados corrompidos: começa do zero */
  }
  const seed = createSeed();
  try {
    localStorage.setItem(KEY, JSON.stringify(seed));
  } catch {
    /* sem armazenamento: o app funciona só nesta sessão */
  }
  return seed;
}

let state: AppState = load();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const channel: BroadcastChannel | null =
  typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;

function reloadFromStorage() {
  state = load();
  notify();
}

channel?.addEventListener("message", (e) => {
  if (e.data?.type === "state") reloadFromStorage();
});
window.addEventListener("storage", (e) => {
  if (e.key === KEY) reloadFromStorage();
});

/**
 * Aplica uma mudança: relê o que está salvo (outra aba pode ter mudado algo),
 * altera, grava e avisa as outras abas.
 */
function update(mutate: (draft: AppState) => void) {
  const fresh = load();
  const draft = structuredClone(fresh);
  mutate(draft);
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    state = fresh;
    notify();
    throw new Error("Sem espaço no aparelho para salvar. Tente uma imagem menor.");
  }
  state = draft;
  notify();
  channel?.postMessage({ type: "state" });
}

export const getState = () => state;
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Hook: devolve o estado atual e re-renderiza quando ele muda (nesta ou em outra aba). */
export function useAppState() {
  return useSyncExternalStore(subscribe, getState);
}

export function resetAll() {
  localStorage.removeItem(KEY);
  update(() => undefined);
}

// ---------------------------------------------------------------- modo coordenador (por aba)

const COORD_KEY = "base21:coordenador";
const coordListeners = new Set<() => void>();

function readCoord() {
  try {
    const param = new URLSearchParams(location.search).get("coord");
    if (param === "1") sessionStorage.setItem(COORD_KEY, "1");
    if (param === "0") sessionStorage.removeItem(COORD_KEY);
    return sessionStorage.getItem(COORD_KEY) === "1";
  } catch {
    return false;
  }
}
let coord = readCoord();

export const isCoordinator = () => coord;
export function setCoordinator(on: boolean) {
  coord = on;
  try {
    if (on) sessionStorage.setItem(COORD_KEY, "1");
    else sessionStorage.removeItem(COORD_KEY);
  } catch {
    /* ignora */
  }
  coordListeners.forEach((l) => l());
}
export function useCoordinator() {
  return useSyncExternalStore(
    (fn) => {
      coordListeners.add(fn);
      return () => coordListeners.delete(fn);
    },
    () => coord,
  );
}

// ---------------------------------------------------------------- abas abertas ("jovens no app")

const TAB_ID = uid();
const presence = new Map<string, number>();
const presenceChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(`${CHANNEL}-presenca`) : null;
presenceChannel?.addEventListener("message", (e) => {
  if (e.data?.id) {
    if (e.data.bye) presence.delete(e.data.id);
    else {
      // Aba nova: responde na hora para ela já contar esta.
      if (!presence.has(e.data.id)) presenceChannel?.postMessage({ id: TAB_ID });
      presence.set(e.data.id, Date.now());
    }
  }
});
const ping = () => presenceChannel?.postMessage({ id: TAB_ID });
ping();
setInterval(ping, 4000);
window.addEventListener("pagehide", () => presenceChannel?.postMessage({ id: TAB_ID, bye: true }));

/** Abas abertas agora (esta incluída). */
function openTabs() {
  const limit = Date.now() - 10_000;
  let n = 1;
  presence.forEach((t, id) => {
    if (t > limit && id !== TAB_ID) n += 1;
  });
  return n;
}

/** Jovens no app: abas abertas + jovens de exemplo do modo demonstração. */
export function useOnlineCount() {
  const [n, setN] = useState(() => openTabs() + JOVENS_DE_EXEMPLO);
  useEffect(() => {
    const t = setInterval(() => setN(openTabs() + JOVENS_DE_EXEMPLO), 2000);
    return () => clearInterval(t);
  }, []);
  return n;
}

// ---------------------------------------------------------------- feed e posts

export const getFeed = (s: AppState = state) => [...s.posts].sort((a, b) => b.createdAt - a.createdAt);

export function toggleAmem(postId: string) {
  update((s) => {
    const p = s.posts.find((x) => x.id === postId);
    if (!p) return;
    p.amemByMe = !p.amemByMe;
    p.amem += p.amemByMe ? 1 : -1;
  });
}

export function toggleSaved(postId: string) {
  update((s) => {
    const p = s.posts.find((x) => x.id === postId);
    if (p) p.saved = !p.saved;
  });
}

export function addComment(postId: string, text: string) {
  const t = text.trim();
  if (!t) return;
  update((s) => {
    const p = s.posts.find((x) => x.id === postId);
    if (p) p.comments.push({ id: uid(), name: s.user.name, text: t });
  });
}

export function votePostPoll(postId: string, option: number) {
  update((s) => {
    const poll = s.posts.find((x) => x.id === postId)?.poll;
    if (!poll || poll.myVote !== undefined) return;
    poll.myVote = option;
    poll.options[option].votes += 1;
  });
}

export interface NewPost {
  tag: PostTag;
  caption: string;
  image?: string;
  linkedTo: string;
  audience: string;
  pollOptions?: string[];
}

export function createPost(input: NewPost) {
  update((s) => {
    const u = s.user;
    const post: Post = {
      id: uid(),
      authorId: ME,
      authorName: u.name,
      authorIni: initials(u.name),
      avatarColor: u.avatarColor,
      pg: input.linkedTo || u.pg,
      createdAt: Date.now(),
      tag: input.tag,
      image: input.image,
      bg: input.image ? undefined : "#1F3A2B",
      overlay: input.image ? undefined : input.tag === "Versículo" ? input.caption : undefined,
      caption: input.caption,
      amem: 0,
      amemByMe: false,
      saved: false,
      comments: [],
      linkedTo: input.linkedTo,
      audience: input.audience,
    };
    if (input.tag === "Enquete" && input.pollOptions?.length) {
      post.poll = { options: input.pollOptions.map((label) => ({ label, votes: 0 })) };
      post.bg = undefined;
    }
    s.posts.unshift(post);
  });
}

// ---------------------------------------------------------------- agenda e classe de sábado

export function toggleEventGoing(eventId: string) {
  update((s) => {
    const e = s.events.find((x) => x.id === eventId);
    if (!e) return;
    if (e.href === "/sabado") {
      s.classGoing = !s.classGoing;
      return;
    }
    e.goingMe = !e.goingMe;
    e.going += e.goingMe ? 1 : -1;
  });
}

export function toggleClassGoing() {
  update((s) => {
    s.classGoing = !s.classGoing;
  });
}

/** Contagem de quem vai à classe deste sábado. */
export const classGoingCount = (s: AppState = state) => s.classGoingBase + (s.classGoing ? 1 : 0);

/** Marca presença na classe. Conta no máximo uma vez por dia. */
export function checkinClass(): boolean {
  let ok = false;
  update((s) => {
    const today = isoDate();
    if (s.user.lastCheckin === today) return;
    s.user.lastCheckin = today;
    s.user.saturdays += 1;
    ok = true;
  });
  return ok;
}

export function inviteFriend() {
  update((s) => {
    s.user.invites += 1;
  });
}

// ---------------------------------------------------------------- lição

export function setStudyDone(day: LessonDayKey, done: boolean) {
  update((s) => {
    const has = s.studyDone.includes(day);
    if (done === has) return;
    if (done) {
      s.studyDone.push(day);
      s.user.lessonDays += 1;
      s.user.studyStreak += 1;
    } else {
      s.studyDone = s.studyDone.filter((d) => d !== day);
      s.user.lessonDays = Math.max(0, s.user.lessonDays - 1);
      s.user.studyStreak = Math.max(0, s.user.studyStreak - 1);
    }
  });
}

export function saveAnswer(day: LessonDayKey, text: string, shared: boolean) {
  update((s) => {
    const u = s.user;
    const mine = s.answers.find((a) => a.day === day && a.authorId === ME);
    if (!text.trim()) {
      s.answers = s.answers.filter((a) => a !== mine);
      return;
    }
    if (mine) {
      mine.text = text.trim();
      mine.shared = shared;
      mine.name = u.name;
    } else {
      s.answers.push({
        id: uid(), day, authorId: ME, name: u.name, ini: initials(u.name), color: u.avatarColor, text: text.trim(), shared,
      });
    }
  });
}

export function setVerseMemorized() {
  update((s) => {
    s.user.verseMemorized = true;
  });
}

export function postStory(text: string) {
  update((s) => {
    s.myStory = { text, createdAt: Date.now() };
  });
}

export function markStorySeen(id: string) {
  update((s) => {
    const st = s.stories.find((x) => x.id === id);
    if (st) st.seen = true;
  });
}

// ---------------------------------------------------------------- oração

export const prayersThisWeek = (s: AppState = state) =>
  s.prayersWeekBase + s.prayers.filter((p) => p.prayedByMe).length;

export function addPrayer(text: string, anonymous: boolean) {
  const t = text.trim();
  if (!t) return;
  update((s) => {
    const u = s.user;
    s.prayers.unshift({
      id: uid(),
      authorId: ME,
      name: anonymous ? "Anônimo" : u.name,
      ini: anonymous ? "?" : initials(u.name),
      color: anonymous ? "#BFC9BC" : u.avatarColor,
      pg: anonymous ? undefined : u.pg,
      createdAt: Date.now(),
      text: t,
      count: 0,
      prayedByMe: false,
      answered: false,
    });
  });
}

export function togglePraying(id: string) {
  update((s) => {
    const p = s.prayers.find((x) => x.id === id);
    if (!p) return;
    p.prayedByMe = !p.prayedByMe;
    p.count += p.prayedByMe ? 1 : -1;
    s.user.prayers = Math.max(0, s.user.prayers + (p.prayedByMe ? 1 : -1));
  });
}

export function toggleAnswered(id: string) {
  update((s) => {
    const p = s.prayers.find((x) => x.id === id);
    if (p && p.authorId === ME) p.answered = !p.answered;
  });
}

// ---------------------------------------------------------------- chat do PG

export function sendPGMessage(text: string) {
  const t = text.trim();
  if (!t) return;
  update((s) => {
    s.pg.messages.push({ id: uid(), authorId: ME, name: "Você", color: "#C8F169", text: t, createdAt: Date.now() });
  });
}

export function votePGPoll(option: number) {
  update((s) => {
    const poll = s.pg.poll;
    if (poll.myVote !== undefined) poll.options[poll.myVote].votes -= 1;
    if (poll.myVote === option) {
      poll.myVote = undefined;
      return;
    }
    poll.myVote = option;
    poll.options[option].votes += 1;
  });
}

// ---------------------------------------------------------------- perfil

export function updateProfile(patch: Partial<Pick<User, "name" | "username" | "pg" | "bio" | "avatarImage" | "coverImage" | "avatarColor">>) {
  update((s) => {
    Object.assign(s.user, patch);
  });
}

// ---------------------------------------------------------------- notificações

export function markNotificationRead(id: string) {
  update((s) => {
    const n = s.notifications.find((x) => x.id === id);
    if (n) n.read = true;
  });
}

export function markAllNotificationsRead() {
  update((s) => {
    s.notifications.forEach((n) => (n.read = true));
  });
}

// ---------------------------------------------------------------- ao vivo

export interface MomentDraft {
  kind: LiveKind;
  question: string;
  options: string[];
  correctIndex?: number;
  pinTop: boolean;
  showResults: boolean;
}

const KIND_LABEL: Record<LiveKind, string> = {
  enquete: "Enquete",
  quiz: "Quiz da lição",
  pergunta: "Pergunta aberta",
  aviso: "Aviso",
};
export const liveKindLabel = (k: LiveKind) => KIND_LABEL[k];

export function launchMoment(draft: MomentDraft) {
  update((s) => {
    const moment: LiveMoment = {
      id: uid(),
      kind: draft.kind,
      question: draft.question.trim() || "[PERGUNTA]",
      options: draft.kind === "enquete" || draft.kind === "quiz" ? draft.options.map((o) => o.trim()).filter(Boolean) : [],
      correctIndex: draft.kind === "quiz" ? draft.correctIndex ?? 0 : undefined,
      status: "live",
      pinTop: draft.pinTop,
      showResults: draft.showResults,
      responses: [],
      launchedAt: Date.now(),
    };
    s.live = moment;
    s.notifications.unshift({
      id: uid(), who: "Ao vivo na Base", text: `${KIND_LABEL[moment.kind]}: ${moment.question}`, createdAt: Date.now(),
      icon: "aovivo", color: "#D64545", href: "/", read: false,
    });
  });
}

export function endMoment() {
  update((s) => {
    if (s.live) {
      s.live.status = "ended";
      s.live.endedAt = Date.now();
    }
  });
}

export const myResponse = (m: LiveMoment | null) => m?.responses.find((r) => r.userId === ME);

export function respondMoment(r: Omit<LiveResponse, "userId">, userId = ME) {
  update((s) => {
    const m = s.live;
    if (!m || m.status !== "live") return;
    if (m.responses.some((x) => x.userId === userId)) return;
    if (r.word !== undefined) {
      const w = r.word.trim().split(/\s+/)[0]?.slice(0, 24);
      if (!w) return;
      m.responses.push({ userId, word: w });
    } else {
      m.responses.push({ userId, ...r });
    }
    if (userId === ME && m.kind === "quiz" && r.option === m.correctIndex) s.user.points += 10;
  });
}

/** Resultado do momento: votos por opção e nuvem de palavras. */
export function momentResults(m: LiveMoment) {
  const counts = m.options.map((_, i) => m.responses.filter((r) => r.option === i).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const pct = counts.map((c) => (total ? Math.round((c / total) * 100) : 0));
  const words = new Map<string, { word: string; n: number }>();
  m.responses.forEach((r) => {
    if (!r.word) return;
    const k = r.word.toLocaleLowerCase("pt-BR");
    const cur = words.get(k);
    if (cur) cur.n += 1;
    else words.set(k, { word: r.word, n: 1 });
  });
  return {
    counts,
    pct,
    total,
    interacted: m.responses.length,
    words: [...words.values()].sort((a, b) => b.n - a.n),
  };
}

// ---------------------------------------------------------------- modo demonstração

const PALAVRAS_DEMO = ["Fé", "Coragem", "Graça", "Esperança", "Confiança", "Paz", "Amor", "Fé", "Graça", "Fé"];

/**
 * Simula a classe respondendo, para testar o painel sem ter 30 aparelhos.
 * Roda só na aba do coordenador. Desligue apagando a chamada em App.tsx.
 */
export function startDemoClass() {
  const timer = setInterval(() => {
    const m = state.live;
    if (!m || m.status !== "live") return;
    const demo = m.responses.filter((r) => r.userId.startsWith("demo-")).length;
    if (demo >= Math.round(JOVENS_DE_EXEMPLO * 0.75)) return;
    if (Math.random() < 0.35) return;
    const id = `demo-${demo + 1}`;
    if (m.kind === "enquete" || m.kind === "quiz") {
      const weights = m.options.map((_, i) => (m.kind === "quiz" && i === m.correctIndex ? 3 : 1 + (i % 2)));
      let r = Math.random() * weights.reduce((a, b) => a + b, 0);
      let option = 0;
      while (option < weights.length - 1 && (r -= weights[option]) > 0) option += 1;
      respondMoment({ option }, id);
    } else if (m.kind === "pergunta") {
      respondMoment({ word: PALAVRAS_DEMO[Math.floor(Math.random() * PALAVRAS_DEMO.length)] }, id);
    } else {
      respondMoment({ ack: true }, id);
    }
  }, 1500);
  return () => clearInterval(timer);
}

export { licao };
