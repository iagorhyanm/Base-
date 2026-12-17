/**
 * CAMADA DE DADOS DO APP
 *
 * Todas as telas leem e alteram os dados só por aqui. Por baixo, `api.ts` fala
 * com o servidor da Base na Hostinger (Node + MySQL) ou, sem VITE_API_URL, roda
 * o mesmo núcleo no navegador (modo demo).
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import type {
  AppState, Event, LessonDayKey, LiveKind, LiveMoment, LiveResponse, Notification, Post, PostTag,
  PrayerDraw, PrayerRequest, RootActive, StudyAnswer, User,
} from "../types";
import { EMPTY_USER } from "./seed";
import { licao } from "./licao";
import { initials, isoDate } from "../utils";
import { call, CallError, fileUrl, forgetIdentity, getIdentity, MODE, onChanges, saveIdentity, serverNow, uploadImage } from "./api";

export { MODE, serverNow } from "./api";

/** Documento como o servidor devolve. */
type D<T = Record<string, any>> = { id: string; ref: string; data: T; created: number; updated: number; mine: boolean; device?: string };
type Dev = {
  id: string; nickname: string; email: string | null; profile: Record<string, any>; created: number;
  perms: string[]; tags: { id: string; name: string; color: string }[]; cargo?: User["cargo"];
};

// ---------------------------------------------------------------- cache bruto

const raw = {
  posts: [] as D[], amens: [] as D[], comments: [] as D[], votes: [] as D[], saves: [] as D[],
  events: [] as D[], going: [] as D[],
  prayers: [] as D[], praying: [] as D[], draws: [] as PrayerDraw[],
  stories: [] as D[],
  answers: [] as D[], notifications: [] as D[],
  live: null as null | { moment: { id: string; created: number; data: any } | null; responses: { device: string; data: any }[]; prayer?: any },
  rootActive: null as RootActive | null,
};
let me: Dev | null = null;
let ready = false;
let needsOnboarding = false;
let error: string | undefined;
let counters = { online: 0, members: 0, prayersWeek: 0 };

// ---------------------------------------------------------------- estado derivado

const listeners = new Set<() => void>();
let state: AppState;
function emit() {
  state = build();
  listeners.forEach((l) => l());
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v : []);
function group(list: D[]) {
  const m = new Map<string, D[]>();
  list.forEach((x) => m.set(x.ref, [...(m.get(x.ref) ?? []), x]));
  return m;
}

function buildUser(): User {
  if (!me) return EMPTY_USER;
  const p = me.profile;
  return {
    id: me.id,
    name: me.nickname,
    username: me.nickname.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, ""),
    pg: p.pg || "",
    bio: p.bio || "",
    avatarColor: p.avatarColor || "#C6F432",
    avatarImage: fileUrl(p.avatarUrl),
    coverImage: fileUrl(p.coverUrl),
    lessonDays: p.lessonDays || 0,
    studyStreak: p.studyStreak || 0,
    saturdays: p.saturdays || 0,
    lastCheckin: p.lastCheckin || undefined,
    prayers: p.prayers || 0,
    points: p.points || 0,
    invites: p.invites || 0,
    verseMemorized: !!p.verseMemorized,
    quarterComplete: (p.lessonDays || 0) >= 13 * 6,
    rootPodiums: p.rootPodiums || 0,
    email: me.email ?? "",
    phone: p.phone || "",
    city: p.city || "",
    bairro: p.bairro || "",
    religion: p.religion || "",
    perms: me.perms ?? [],
    tags: me.tags ?? [],
    cargo: me.cargo ?? "jovem",
  };
}

function build(): AppState {
  const user = buildUser();
  const amens = group(raw.amens), comments = group(raw.comments), votes = group(raw.votes);
  const saved = new Set(raw.saves.map((s) => s.ref));
  const posts: Post[] = raw.posts.map((p) => {
    const d = p.data;
    const pv = votes.get(p.id) ?? [];
    const options = arr(d.poll?.options);
    return {
      id: p.id, authorId: p.device ?? "", authorName: d.authorName, authorIni: d.authorIni, avatarColor: d.avatarColor || "#C6F432",
      pg: d.pg, createdAt: p.created, tag: d.tag, image: fileUrl(d.image), bg: d.bg || undefined, overlay: d.overlay || undefined,
      caption: d.caption, amem: amens.get(p.id)?.length ?? 0, amemByMe: (amens.get(p.id) ?? []).some((a) => a.mine),
      saved: saved.has(p.id), comments: (comments.get(p.id) ?? []).map((c) => ({ id: c.id, authorId: c.mine ? user.id : c.device, name: c.data.name, text: c.data.text })),
      poll: options.length ? { options: options.map((label, i) => ({ label, votes: pv.filter((v) => v.data.option === i).length })), myVote: pv.find((v) => v.mine)?.data.option } : undefined,
      linkedTo: d.linkedTo, audience: d.audience,
    };
  });

  const going = group(raw.going);
  const events: Event[] = raw.events
    .map((e) => ({ ...e.data, id: e.id, going: going.get(e.id)?.length ?? 0, goingMe: (going.get(e.id) ?? []).some((g) => g.mine), href: e.data.href || undefined } as Event & { sort?: number }))
    .sort((a, b) => ((a as { sort?: number }).sort ?? 0) - ((b as { sort?: number }).sort ?? 0));
  const classEvent = events.find((e) => e.href === "/sabado");

  const praying = group(raw.praying);
  const prayers: PrayerRequest[] = raw.prayers.map((p) => ({
    id: p.id, authorId: p.mine ? user.id : p.device ?? "", name: p.data.name, ini: p.data.ini, color: p.data.color || "#BFC9BC",
    pg: p.data.pg || undefined, createdAt: p.created, text: p.data.text, count: praying.get(p.id)?.length ?? 0,
    prayedByMe: (praying.get(p.id) ?? []).some((x) => x.mine), answered: !!p.data.answered,
  }));

  const answers: StudyAnswer[] = raw.answers.map((a) => ({
    id: a.id, day: a.data.day, authorId: a.mine ? user.id : a.device ?? "", name: a.data.name, ini: a.data.ini, color: a.data.color, text: a.data.text, shared: !!a.data.shared,
  }));


  const lm = raw.live?.moment;
  const live: LiveMoment | null = lm
    ? {
        id: lm.id, kind: lm.data.kind, question: lm.data.question, options: arr(lm.data.options),
        correctIndex: lm.data.kind === "quiz" ? lm.data.correctIndex : undefined, status: lm.data.status,
        phase: lm.data.phase ?? null, pinTop: !!lm.data.pinTop, showResults: !!lm.data.showResults,
        responses: (raw.live?.responses ?? []).map((r) => ({ userId: r.device, option: r.data.option, word: r.data.word, ack: r.data.ack })),
        launchedAt: lm.data.startedAt ?? lm.created, endedAt: lm.data.endedAt,
        prayer: raw.live?.prayer ?? null,
      }
    : null;

  const read = new Set(arr(me?.profile.readNotifs));
  const joined = me?.created ?? 0;
  const notifications: Notification[] = raw.notifications.map((n) => ({
    id: n.id, who: n.data.who, text: n.data.text, createdAt: n.created, icon: n.data.icon || "agenda", color: n.data.color || "#C6F432",
    href: n.data.href || "/", read: read.has(n.id) || n.created < joined,
  }));

  const seen = new Set(arr(me?.profile.storiesSeen));
  return {
    ready, needsOnboarding, error, user, posts, events,
    classGoing: classEvent?.goingMe ?? false,
    classGoingCount: classEvent?.going ?? 0,
    studyDone: arr(me?.profile.studyDone).filter((k) => k.startsWith(`${licao.number}:`)).map((k) => k.split(":")[1] as LessonDayKey),
    answers, prayers, prayersWeek: counters.prayersWeek,
    live, notifications,
    stories: raw.stories.map((s) => ({
      id: s.id, label: s.data.label, ini: s.data.ini, bg: s.data.bg, title: s.data.title, text: s.data.text, href: s.data.href || undefined, seen: seen.has(s.id),
    })),
    myStory: me?.profile.myStory?.text ? me.profile.myStory : undefined,
    myDraws: raw.draws,
    rootActive: raw.rootActive,
  };
}
state = build();

export const getState = () => state;
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function useAppState() {
  return useSyncExternalStore(subscribe, getState);
}

// ---------------------------------------------------------------- busca por grupos

type Group = "feed" | "agenda" | "prayers" | "answers" | "notifications" | "live" | "root" | "me" | "grupos" | "checkin";
const ALL: Group[] = ["feed", "agenda", "prayers", "answers", "notifications", "live", "root"];

async function fetchGroup(g: Group) {
  switch (g) {
    case "feed": {
      const r = await call<{ posts: D[]; amens: D[]; comments: D[]; votes: D[]; saves: D[]; stories: D[] }>("feed");
      Object.assign(raw, r);
      break;
    }
    case "agenda":
      Object.assign(raw, await call("agenda"));
      break;
    case "prayers": {
      const r = await call<{ prayers: D[]; praying: D[]; draws: PrayerDraw[] }>("prayers");
      Object.assign(raw, r);
      break;
    }
    case "grupos":
    case "checkin":
      // Essas telas buscam os próprios dados (ver onGroupsChange e onCheckinChange).
      break;
    case "answers":
      raw.answers = await call("answers", { lesson: licao.number });
      break;
    case "notifications":
      raw.notifications = await call("notifications");
      break;
    case "live":
      raw.live = await call("live");
      scheduleReveal();
      break;
    case "root":
      raw.rootActive = await call("rootActive");
      break;
    case "me":
      me = await call("me");
      break;
  }
}

const TOPIC_GROUPS: Record<string, Group[]> = {
  posts: ["feed"], amens: ["feed"], comments: ["feed"], post_votes: ["feed"], saves: ["feed"],
  events: ["agenda"], event_going: ["agenda"],
  prayers: ["prayers"], prayer_praying: ["prayers"],
  groups: ["grupos"], group_messages: ["grupos"], stories: ["feed"], tags: ["me"], members: ["me"],
  answers: ["answers"], notifications: ["notifications"],
  live_moments: ["live"], live_responses: ["live"], prayer_letters: ["live"], prayer_draws: ["live", "prayers"],
  root_games: ["root"], root_players: ["root"], root_answers: ["root"],
  checkins: ["checkin"], checkin_codes: ["checkin"], points_ledger: ["checkin"],
};

/** Quem quer saber de check-ins e pontos (exibição do QR, relatório, meus pontos). */
const checkinListeners = new Set<() => void>();
export const onCheckinChange = (fn: () => void) => {
  checkinListeners.add(fn);
  return () => {
    checkinListeners.delete(fn);
  };
};

/** Quem quer saber de mudanças no Base Root (telão, celular no jogo). */
const rootListeners = new Set<() => void>();
export const onRootChange = (fn: () => void) => {
  rootListeners.add(fn);
  return () => {
    rootListeners.delete(fn);
  };
};

/** Quem quer saber de qualquer mudança, pelo nome da coleção (telão e controle remoto). */
const topicListeners = new Set<(topics: string[]) => void>();
export const onTopics = (fn: (topics: string[]) => void) => {
  topicListeners.add(fn);
  return () => {
    topicListeners.delete(fn);
  };
};

/** Quem quer saber de mudanças nos grupos (lista de grupos, conversa aberta). */
const groupListeners = new Set<() => void>();
export const onGroupsChange = (fn: () => void) => {
  groupListeners.add(fn);
  return () => {
    groupListeners.delete(fn);
  };
};

/**
 * Envelope de oração: o pedido sorteado só chega quando o telão mostra
 * "OLHA SEU CELULAR!". Busca de novo exatamente nessa hora (relógio do servidor).
 */
let revealTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleReveal() {
  const at = raw.live?.prayer?.revealAt as number | null | undefined;
  if (revealTimer) clearTimeout(revealTimer);
  revealTimer = null;
  if (!at || raw.live?.prayer?.draw) return;
  const wait = at - serverNow();
  if (wait < -60_000) return;
  revealTimer = setTimeout(() => refresh(["live", "prayers"], 0), Math.max(0, wait) + 120);
}

const pending = new Set<Group>();
let timer: ReturnType<typeof setTimeout> | null = null;
function refresh(groups: Group[], delay = 80) {
  groups.forEach((g) => pending.add(g));
  if (timer) return;
  timer = setTimeout(async () => {
    timer = null;
    const gs = [...pending];
    pending.clear();
    if (gs.includes("root")) rootListeners.forEach((l) => l());
    if (gs.includes("grupos")) groupListeners.forEach((l) => l());
    if (gs.includes("checkin")) checkinListeners.forEach((l) => l());
    await Promise.allSettled(gs.map(fetchGroup));
    emit();
  }, delay);
}

async function refreshCounters() {
  if (!me) return;
  try {
    counters = await call("counters", { pg: me.profile.pg || "" });
    emit();
  } catch {
    /* mantém */
  }
}

let started = false;
async function startSession() {
  if (started) return;
  started = true;
  await Promise.allSettled(ALL.map(fetchGroup));
  ready = true;
  emit();
  onChanges((topics) => {
    topicListeners.forEach((l) => l(topics));
    const gs = topics.includes("*") ? ALL : [...new Set(topics.flatMap((t) => TOPIC_GROUPS[t] ?? []))];
    if (gs.length) refresh(gs);
    if (topics.includes("prayer_praying")) refreshCounters();
  });
  const beat = () => document.visibilityState !== "hidden" && call("heartbeat").catch(() => undefined);
  beat();
  refreshCounters();
  setInterval(beat, 30_000);
  setInterval(refreshCounters, 30_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      beat();
      refresh(ALL, 0);
    }
  });
}

/** Abre a sessão deste aparelho. Chamado uma vez ao abrir o app. */
export async function init() {
  if (!getIdentity()) {
    needsOnboarding = true;
    ready = true;
    emit();
    return;
  }
  try {
    me = await call("me");
    await startSession();
  } catch (e) {
    if (e instanceof CallError && (e.status === 401 || e.status === 403)) {
      forgetIdentity();
      needsOnboarding = true;
      ready = true;
    } else error = "Não deu para falar com o servidor da Base. Confira a internet e tente de novo.";
    emit();
  }
}

export interface SignupData {
  name: string;
  email: string;
  password: string;
  phone: string;
  city: string;
  bairro: string;
  religion: "adventista" | "visita";
}

async function enter(r: { token: string; me: Dev }) {
  saveIdentity({ id: r.me.id, token: r.token });
  me = r.me;
  needsOnboarding = false;
  error = undefined;
  ready = false;
  emit();
  await startSession();
}

/** Cria a conta e já entra. */
export async function signup(data: SignupData) {
  await enter(await call("signup", { ...data }));
}

/** Entra com e-mail e senha. */
export async function login(email: string, password: string) {
  await enter(await call("login", { email, password }));
}

/**
 * Para a animação do login: confere a senha no servidor e devolve uma função
 * que só abre a sessão quando a animação pede (a tela do Feed aparece por baixo).
 */
export async function loginPrepare(email: string, password: string) {
  const r = await call<{ token: string; me: Dev }>("login", { email, password });
  return () => enter(r);
}
export async function signupPrepare(data: SignupData) {
  const r = await call<{ token: string; me: Dev }>("signup", { ...data });
  return () => enter(r);
}

/** Sai da conta neste aparelho. */
export async function logout() {
  const ident = getIdentity();
  try {
    if (ident) await call("logout", { token: ident.token });
  } catch {
    /* sai mesmo sem internet */
  }
  forgetIdentity();
  location.href = "/";
}

/** Marca no perfil que o app está instalado na tela de início (para o dashboard). */
export async function markInstalled() {
  if (me && !me.profile.installed) await patchMe({ set: { installed: true } }).catch(() => undefined);
}

/** Chamado a cada troca de tela: atualiza na hora o que a tela mostra. */
export function setRoute(pathname: string) {
  if (!started) return;
  const g: Group[] =
    pathname === "/" ? ["feed", "live", "notifications"]
    : pathname === "/oracao" ? ["prayers"]
    : pathname.startsWith("/licao") ? ["answers"]
    : pathname === "/agenda" || pathname === "/sabado" ? ["agenda"]
    : pathname === "/notificacoes" ? ["notifications"]
    : pathname === "/ao-vivo" ? ["live"]
    : [];
  if (g.length) refresh(g, 0);
}

// ---------------------------------------------------------------- escrita

function requireMe() {
  if (!me) throw new Error("Entre no app primeiro.");
  return me;
}

async function run(fn: () => Promise<unknown>, ...groups: Group[]) {
  await fn();
  await Promise.allSettled(groups.map(fetchGroup));
  emit();
}

async function patchMe(args: { nickname?: string; set?: Record<string, unknown>; inc?: Record<string, number> }) {
  me = await call("patchMe", args);
  emit();
}

function notify(device: string | undefined, text: string, icon: Notification["icon"], href: string) {
  const u = requireMe();
  if (!device || device === u.id) return;
  call("create", { col: "notifications", ref: device, data: { who: u.nickname, text, icon, color: icon === "oracao" ? "#FFD23F" : "#F5F0E6", href } }).catch(() => undefined);
}

// ---------------------------------------------------------------- jovens no app

export function useOnlineCount() {
  const [n, setN] = useState(counters.online);
  useEffect(() => subscribe(() => setN(counters.online)), []);
  return Math.max(n, 1);
}

// ---------------------------------------------------------------- permissões (pelas tags da conta)

export type Perm = "aoVivo" | "envelope" | "root" | "notificar" | "grupos" | "checkin" | "telao" | "moderar" | "membros" | "tags" | "limpeza";

/** A conta pode fazer isso? (as permissões vêm das tags, definidas no dashboard da Direção) */
export const can = (perm: Perm, s: AppState = state) => s.user.perms.includes(perm);
export function useCan(perm: Perm) {
  return useAppState().user.perms.includes(perm);
}
/** Coordena alguma coisa ao vivo (Painel Ao Vivo). */
export function useCoordinator() {
  const p = useAppState().user.perms;
  return p.includes("aoVivo") || p.includes("envelope");
}

// ---------------------------------------------------------------- feed e posts

export const getFeed = (s: AppState = state) => [...s.posts].sort((a, b) => b.createdAt - a.createdAt);

export async function toggleAmem(postId: string) {
  const mine = raw.amens.find((a) => a.ref === postId && a.mine);
  await run(async () => {
    if (mine) await call("remove", { col: "amens", id: mine.id });
    else {
      await call("create", { col: "amens", ref: postId });
      notify(raw.posts.find((p) => p.id === postId)?.device, "disse amém no seu post", "amem", `/#post-${postId}`);
    }
  }, "feed");
}

export async function toggleSaved(postId: string) {
  const mine = raw.saves.find((s) => s.ref === postId);
  await run(() => (mine ? call("remove", { col: "saves", id: mine.id }) : call("create", { col: "saves", ref: postId })), "feed");
}

export async function addComment(postId: string, text: string) {
  const t = text.trim();
  if (!t) return;
  const u = requireMe();
  await run(async () => {
    await call("create", { col: "comments", ref: postId, data: { name: u.nickname, text: t } });
    notify(raw.posts.find((p) => p.id === postId)?.device, `comentou no seu post: "${t.slice(0, 60)}"`, "amem", `/#post-${postId}`);
  }, "feed");
}

export async function votePostPoll(postId: string, option: number) {
  await run(() => call("create", { col: "post_votes", ref: postId, data: { option } }), "feed");
}

export interface NewPost {
  tag: PostTag;
  caption: string;
  image?: string;
  linkedTo: string;
  audience: string;
  pollOptions?: string[];
}

export async function createPost(input: NewPost) {
  const u = buildUser();
  const image = input.image ? await uploadImage(input.image) : undefined;
  await run(
    () =>
      call("create", {
        col: "posts",
        data: {
          authorName: u.name, authorIni: initials(u.name), avatarColor: u.avatarColor, pg: input.linkedTo || "", tag: input.tag,
          caption: input.caption, linkedTo: input.linkedTo, audience: input.audience, image,
          bg: image || input.tag === "Enquete" ? "" : "#172A1F",
          overlay: !image && input.tag === "Versículo" ? input.caption : "",
          poll: input.tag === "Enquete" && input.pollOptions?.length ? { options: input.pollOptions } : undefined,
        },
      }),
    "feed",
  );
}

/** Apaga um post (quem postou, ou quem tem a permissão de moderar). Leva junto améns e comentários. */
export async function deletePost(postId: string) {
  await run(() => call("remove", { col: "posts", id: postId }), "feed");
}

// ---------------------------------------------------------------- agenda e classe de sábado

export async function toggleEventGoing(eventId: string) {
  const mine = raw.going.find((g) => g.ref === eventId && g.mine);
  await run(() => (mine ? call("remove", { col: "event_going", id: mine.id }) : call("create", { col: "event_going", ref: eventId })), "agenda");
}

export async function toggleClassGoing() {
  const ev = raw.events.find((e) => e.data.href === "/sabado");
  if (ev) await toggleEventGoing(ev.id);
}

export const classGoingCount = (s: AppState = state) => s.classGoingCount;

export async function checkinClass(): Promise<boolean> {
  const u = requireMe();
  const today = isoDate();
  if (u.profile.lastCheckin === today) return false;
  await patchMe({ set: { lastCheckin: today }, inc: { saturdays: 1 } });
  return true;
}

export async function inviteFriend() {
  await patchMe({ inc: { invites: 1 } });
}

// ---------------------------------------------------------------- lição

export async function setStudyDone(day: LessonDayKey, done: boolean) {
  const u = requireMe();
  const key = `${licao.number}:${day}`;
  const list = arr(u.profile.studyDone);
  if (done === list.includes(key)) return;
  if (done) await patchMe({ set: { studyDone: [...list, key].slice(-60) }, inc: { lessonDays: 1, studyStreak: 1 } });
  else await patchMe({ set: { studyDone: list.filter((k) => k !== key) }, inc: { lessonDays: -1, studyStreak: -1 } });
}

export async function saveAnswer(day: LessonDayKey, text: string, shared: boolean) {
  const u = buildUser();
  const mine = raw.answers.find((a) => a.data.day === day && a.mine);
  const t = text.trim();
  await run(async () => {
    if (!t) {
      if (mine) await call("remove", { col: "answers", id: mine.id });
      return;
    }
    const data = { day, name: u.name, ini: initials(u.name), color: u.avatarColor, text: t, shared };
    if (mine) await call("update", { col: "answers", id: mine.id, data });
    else await call("create", { col: "answers", ref: `${licao.number}:${day}`, data });
  }, "answers");
}

export const setVerseMemorized = () => patchMe({ set: { verseMemorized: true } });
export const postStory = (text: string) => patchMe({ set: { myStory: { text, createdAt: Date.now() } } });
export async function markStorySeen(id: string) {
  const list = arr(requireMe().profile.storiesSeen);
  if (!list.includes(id)) await patchMe({ set: { storiesSeen: [...list, id] } });
}

// ---------------------------------------------------------------- oração

export const prayersThisWeek = (s: AppState = state) => s.prayersWeek;

export async function addPrayer(text: string, anonymous: boolean) {
  const t = text.trim();
  if (!t) return;
  const u = buildUser();
  await run(
    () =>
      call("create", {
        col: "prayers",
        data: {
          anonymous, name: anonymous ? "Anônimo" : u.name, ini: anonymous ? "?" : initials(u.name), color: anonymous ? "#BFC9BC" : u.avatarColor,
          pg: anonymous ? "" : u.pg, text: t, answered: false,
        },
      }),
    "prayers",
  );
}

export async function togglePraying(id: string) {
  const mine = raw.praying.find((p) => p.ref === id && p.mine);
  await run(async () => {
    if (mine) {
      await call("remove", { col: "prayer_praying", id: mine.id });
      await patchMe({ inc: { prayers: -1 } });
    } else {
      await call("create", { col: "prayer_praying", ref: id });
      await patchMe({ inc: { prayers: 1 } });
      notify(raw.prayers.find((p) => p.id === id)?.device, "está orando pelo seu pedido", "oracao", "/oracao");
    }
  }, "prayers");
  refreshCounters();
}

export async function toggleAnswered(id: string) {
  const p = raw.prayers.find((x) => x.id === id);
  if (p) await run(() => call("update", { col: "prayers", id, data: { answered: !p.data.answered } }), "prayers");
}

// ---------------------------------------------------------------- grupos e direção (as telas chamam o servidor direto)

export { call as callServer };

// ---------------------------------------------------------------- perfil

export async function updateProfile(
  patch: Partial<Pick<User, "name" | "pg" | "bio" | "avatarImage" | "coverImage" | "avatarColor" | "phone" | "city" | "bairro" | "religion">>,
) {
  const cur = buildUser();
  const set: Record<string, unknown> = {};
  for (const k of ["pg", "phone", "city", "bairro", "religion"] as const) if (patch[k] !== undefined) set[k] = patch[k]!.trim();
  if (patch.bio !== undefined) set.bio = patch.bio;
  if (patch.avatarColor !== undefined) set.avatarColor = patch.avatarColor;
  for (const [k, field] of [["avatarImage", "avatarUrl"], ["coverImage", "coverUrl"]] as const) {
    const v = patch[k];
    if (v === cur[k]) continue;
    set[field] = v?.startsWith("data:") ? await uploadImage(v) : v ?? null;
  }
  await patchMe({ nickname: patch.name, set });
  refreshCounters();
}

// ---------------------------------------------------------------- notificações

export async function markNotificationRead(id: string) {
  const list = arr(requireMe().profile.readNotifs);
  if (!list.includes(id)) await patchMe({ set: { readNotifs: [...list, id].slice(-200) } });
}
export async function markAllNotificationsRead() {
  const list = arr(requireMe().profile.readNotifs);
  await patchMe({ set: { readNotifs: [...new Set([...list, ...state.notifications.map((n) => n.id)])].slice(-200) } });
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
  oracao: "Envelope de oração",
};
export const liveKindLabel = (k: LiveKind) => KIND_LABEL[k];

export async function launchMoment(draft: MomentDraft) {
  await run(() => call("liveLaunch", { ...draft }), "live", "notifications");
}
export async function endMoment() {
  const m = state.live;
  if (m) await run(() => call("liveEnd", { id: m.id }), "live");
}
export const liveHistory = () => call<{ id: string; created: number; data: any }[]>("liveHistory");
export const reopenMoment = (id: string) => run(() => call("liveReopen", { id }), "live");

export const myResponse = (m: LiveMoment | null) => m?.responses.find((r) => r.userId === state.user.id);

export async function respondMoment(r: Omit<LiveResponse, "userId">) {
  const m = state.live;
  if (!m || m.status !== "live" || myResponse(m)) return;
  const word = r.word?.trim().split(/\s+/)[0]?.slice(0, 24);
  if (r.word !== undefined && !word) return;
  await run(async () => {
    await call("create", { col: "live_responses", ref: m.id, data: { option: r.option, word, ack: r.ack } });
    me = await call("me");
  }, "live");
}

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
  return { counts, pct, total, interacted: m.responses.length, words: [...words.values()].sort((a, b) => b.n - a.n) };
}

// ---------------------------------------------------------------- envelope de oração

export const sendLetter = (momentId: string, text: string, revealName: boolean) =>
  run(() => call("letterSend", { momentId, text, revealName }), "live");
export const hideLetter = (id: string, hidden: boolean) => run(() => call("letterHide", { id, hidden }), "live");
export const prayerPhase = (momentId: string, phase: "sorteio" | "revelacao") => run(() => call("prayerPhase", { momentId, phase }), "live");
export const scratchDraw = (drawId: string) => run(() => call("scratch", { drawId }), "live", "prayers");
/** Recado direto para alguém (vira notificação dele): "Mandar mensagem" e "Orar juntos". */
export async function sendNote(device: string, text: string) {
  const u = requireMe();
  await call("create", { col: "notifications", ref: device, data: { who: u.nickname, text, icon: "oracao", color: "#FFD23F", href: "/oracao" } });
}

// ---------------------------------------------------------------- base root

export { call as rootCall };

// ---------------------------------------------------------------- telão (sem conta)

/** Telões só leem; não precisam de apelido. */
export async function startTelao() {
  ready = true;
  emit();
  try {
    raw.live = await call("live");
    emit();
  } catch {
    /* tenta de novo */
  }
  onChanges((topics) => {
    topicListeners.forEach((l) => l(topics));
    if (topics.some((t) => ["live_moments", "live_responses", "*"].includes(t))) {
      call("live").then((l) => {
        raw.live = l as typeof raw.live;
        emit();
      }).catch(() => undefined);
    }
    if (topics.some((t) => t.startsWith("root_") || t === "*")) rootListeners.forEach((l) => l());
  });
}

export { licao, MODE as dataMode };

// ---------------------------------------------------------------- pessoas (foto e nome atuais)

export interface Person { id: string; nickname: string; pg: string; avatarColor: string; avatarUrl?: string }
const people = new Map<string, { p: Person | null; at: number }>();
const peopleListeners = new Set<() => void>();
const wanted = new Set<string>();
let peopleTimer: ReturnType<typeof setTimeout> | null = null;

/** Busca em lote (uma chamada para várias pessoas) quem ainda não está no cache ou está velho. */
function wantPerson(id: string) {
  const c = people.get(id);
  if (c && Date.now() - c.at < 120_000) return;
  if (!c) people.set(id, { p: null, at: Date.now() });
  wanted.add(id);
  if (peopleTimer) return;
  peopleTimer = setTimeout(async () => {
    peopleTimer = null;
    const ids = [...wanted];
    wanted.clear();
    try {
      const r = await call<Record<string, Omit<Person, "id">>>("names", { ids });
      for (const id of ids) {
        const x = r[id];
        people.set(id, { p: x ? { id, nickname: x.nickname, pg: x.pg ?? "", avatarColor: x.avatarColor || "#C6F432", avatarUrl: fileUrl(x.avatarUrl) } : null, at: Date.now() });
      }
      peopleListeners.forEach((l) => l());
    } catch {
      ids.forEach((id) => people.delete(id));
    }
  }, 40);
}

/** Nome, foto e cor atuais de uma pessoa (a própria conta vem do perfil carregado). */
export function usePerson(id: string | undefined | null): Person | null {
  const [, force] = useState(0);
  const mine = !!id && id === me?.id;
  useEffect(() => {
    if (!id || mine || id === "sistema") return;
    const on = () => force((n) => n + 1);
    peopleListeners.add(on);
    wantPerson(id);
    return () => {
      peopleListeners.delete(on);
    };
  }, [id, mine]);
  if (!id) return null;
  if (mine && me) return { id: me.id, nickname: me.nickname, pg: me.profile.pg || "", avatarColor: me.profile.avatarColor || "#C6F432", avatarUrl: fileUrl(me.profile.avatarUrl) };
  return people.get(id)?.p ?? null;
}

/** Perfil público de outra pessoa (sem e-mail, telefone ou endereço). */
export const getProfile = (id: string) => call<PublicProfile>("profile", { id });
export interface PublicProfile {
  id: string; nickname: string; pg: string; bio: string; avatarColor: string; avatarUrl?: string; coverUrl?: string; created: number;
  tags: { id: string; name: string; color: string }[];
  stats: { lessonDays: number; saturdays: number; prayers: number; invites: number; verseMemorized: boolean; quarterComplete: boolean; rootPodiums: number; points: number };
}
