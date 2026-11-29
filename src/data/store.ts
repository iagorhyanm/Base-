/**
 * CAMADA DE DADOS DO APP
 *
 * Todas as telas leem e alteram os dados só por aqui. Os dados ficam no
 * PocketBase da Hostinger (mesmo domínio do site, em /api) e chegam em tempo
 * real a todos os aparelhos pelas assinaturas (realtime) do PocketBase.
 *
 * Cada aparelho tem uma conta própria, criada na primeira vez que o jovem
 * diz o nome (sem senha para ele digitar: a senha fica guardada no aparelho).
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import PocketBase, { type RecordModel } from "pocketbase";
import type {
  AppState, Event, LessonDayKey, LiveKind, LiveMoment, LiveResponse, Notification, PGMessage, Post, PostTag,
  PrayerRequest, StudyAnswer, User,
} from "../types";
import { AVATAR_COLORS, EMPTY_USER, STORIES } from "./seed";
import { licao } from "./licao";
import { initials, isoDate, uid } from "../utils";

const PB_URL = (import.meta.env.VITE_PB_URL as string | undefined) || (import.meta.env.DEV ? "https://base.bylab21.com" : location.origin);
export const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);

const CRED_KEY = "base21:conta";
type Creds = { email: string; password: string };

// ---------------------------------------------------------------- cache bruto

type R = RecordModel;
const raw: Record<string, R[]> = {};
let me: R | null = null;
let ready = false;
let needsOnboarding = false;
let error: string | undefined;
let onlineCount = 0;
let prayersWeek = 0;
let pgMembers = 0;

/**
 * Os dados são buscados em grupos, cada um numa chamada só (com os registros
 * ligados vindo juntos pelo "expand" do PocketBase), para pesar pouco no servidor.
 */
type Group = "feed" | "live" | "agenda" | "prayers" | "pg" | "answers" | "notifications";
const ALL_GROUPS: Group[] = ["feed", "live", "agenda", "prayers", "pg", "answers", "notifications"];

const flat = (items: R[], rel: string) => items.flatMap((x) => (x.expand?.[rel] as R[] | undefined) ?? []);
const lastJson: Partial<Record<Group, string>> = {};

/** Busca um grupo. Devolve true se algo mudou desde a última vez. */
async function fetchGroup(g: Group): Promise<boolean> {
  let snapshot: unknown;
  switch (g) {
    case "feed": {
      const items = (await pb.collection("posts").getList(1, 100, {
        sort: "-created", skipTotal: true, expand: "amens_via_post,comments_via_post,post_votes_via_post,saves_via_post",
      })).items;
      raw.posts = items;
      raw.amens = flat(items, "amens_via_post");
      raw.comments = flat(items, "comments_via_post").sort((x, y) => ts(x) - ts(y));
      raw.post_votes = flat(items, "post_votes_via_post");
      raw.saves = flat(items, "saves_via_post");
      snapshot = items;
      break;
    }
    case "live": {
      const items = (await pb.collection("live_moments").getList(1, 1, { sort: "-created", skipTotal: true, expand: "live_responses_via_moment" })).items;
      raw.live_moments = items;
      raw.live_responses = flat(items, "live_responses_via_moment");
      snapshot = items;
      break;
    }
    case "agenda": {
      const items = await pb.collection("events").getFullList({ sort: "sort", expand: "event_going_via_event" });
      raw.events = items;
      raw.event_going = flat(items, "event_going_via_event");
      snapshot = items;
      break;
    }
    case "prayers": {
      const items = (await pb.collection("prayers").getList(1, 100, { sort: "-created", skipTotal: true, expand: "prayer_praying_via_prayer" })).items;
      raw.prayers = items;
      raw.prayer_praying = flat(items, "prayer_praying_via_prayer");
      snapshot = items;
      break;
    }
    case "pg": {
      const [pgs, polls] = await Promise.all([
        pb.collection("pgs").getFullList({ sort: "sort" }),
        pb.collection("pg_polls").getFullList({ expand: "pg_poll_votes_via_poll" }),
      ]);
      const pgRec = pgs.find((p) => p.name === me?.pg) ?? pgs[0];
      const msgs = pgRec
        ? (await pb.collection("pg_messages").getList(1, 200, { sort: "-created", skipTotal: true, filter: pb.filter("pg = {:p}", { p: pgRec.id }) })).items
        : [];
      raw.pgs = pgs;
      raw.pg_polls = polls;
      raw.pg_poll_votes = flat(polls, "pg_poll_votes_via_poll");
      raw.pg_messages = msgs;
      snapshot = [pgs, polls, msgs];
      break;
    }
    case "answers": {
      const items = await pb.collection("answers").getFullList({ filter: pb.filter("lesson = {:l}", { l: licao.number }) });
      raw.answers = items;
      snapshot = items;
      break;
    }
    case "notifications": {
      const items = (await pb.collection("notifications").getList(1, 50, { sort: "-created", skipTotal: true })).items;
      raw.notifications = items;
      snapshot = items;
      break;
    }
  }
  const json = JSON.stringify(snapshot);
  const changed = json !== lastJson[g];
  lastJson[g] = json;
  return changed;
}

// ---------------------------------------------------------------- estado derivado

const listeners = new Set<() => void>();
let state: AppState;

function emit() {
  state = build();
  listeners.forEach((l) => l());
}

const toMs = (s: string) => new Date(s.replace(" ", "T")).getTime();
const ts = (r: R) => toMs(r.created);
const fileUrl = (r: R, f: string) => (r[f] ? pb.files.getURL(r, r[f]) : undefined);
const byUser = (list: R[] | undefined, userId: string) => (list ?? []).some((x) => x.user === userId);
const arr = (v: unknown): string[] => (Array.isArray(v) ? v : []);

function buildUser(): User {
  if (!me) return EMPTY_USER;
  return {
    id: me.id,
    name: me.name || "Jovem da Base",
    username: me.username || "",
    pg: me.pg || "",
    bio: me.bio || "",
    avatarColor: me.avatarColor || "#C8F169",
    avatarImage: fileUrl(me, "avatar"),
    coverImage: fileUrl(me, "cover"),
    lessonDays: me.lessonDays || 0,
    studyStreak: me.studyStreak || 0,
    saturdays: me.saturdays || 0,
    lastCheckin: me.lastCheckin || undefined,
    prayers: me.prayers || 0,
    points: me.points || 0,
    invites: me.invites || 0,
    verseMemorized: !!me.verseMemorized,
    quarterComplete: (me.lessonDays || 0) >= 13 * 6,
  };
}

function group(list: R[] | undefined, key: string) {
  const m = new Map<string, R[]>();
  (list ?? []).forEach((x) => m.set(x[key], [...(m.get(x[key]) ?? []), x]));
  return m;
}

function build(): AppState {
  const user = buildUser();
  const myId = user.id;
  const amens = group(raw.amens, "post");
  const comments = group(raw.comments, "post");
  const votes = group(raw.post_votes, "post");
  const saved = new Set((raw.saves ?? []).map((x) => x.post));

  const posts: Post[] = (raw.posts ?? []).map((p) => {
    const pv = votes.get(p.id) ?? [];
    const options = arr(p.poll?.options);
    return {
      id: p.id,
      authorId: p.author || "",
      authorName: p.authorName,
      authorIni: p.authorIni,
      avatarColor: p.avatarColor || "#C8F169",
      pg: p.pg,
      createdAt: ts(p),
      tag: p.tag,
      image: fileUrl(p, "image"),
      bg: p.bg || undefined,
      overlay: p.overlay || undefined,
      caption: p.caption,
      amem: amens.get(p.id)?.length ?? 0,
      amemByMe: byUser(amens.get(p.id), myId),
      saved: saved.has(p.id),
      comments: (comments.get(p.id) ?? []).map((c) => ({ id: c.id, name: c.name, text: c.text })),
      poll: options.length
        ? {
            options: options.map((label, i) => ({ label, votes: pv.filter((v) => v.option === i).length })),
            myVote: pv.find((v) => v.user === myId)?.option,
          }
        : undefined,
      linkedTo: p.linkedTo,
      audience: p.audience,
    };
  });

  const going = group(raw.event_going, "event");
  const events: Event[] = (raw.events ?? []).map((e) => ({
    id: e.id,
    weekday: e.weekday,
    time: e.time,
    kind: e.kind,
    kindLabel: e.kindLabel,
    title: e.title,
    place: e.place,
    going: going.get(e.id)?.length ?? 0,
    goingMe: byUser(going.get(e.id), myId),
    color: e.color || "#F2EAD9",
    href: e.href || undefined,
  }));
  const classEvent = events.find((e) => e.href === "/sabado");

  const praying = group(raw.prayer_praying, "prayer");
  const prayers: PrayerRequest[] = (raw.prayers ?? []).map((p) => ({
    id: p.id,
    authorId: p.user || "",
    name: p.name,
    ini: p.ini,
    color: p.color || "#BFC9BC",
    pg: p.pg || undefined,
    createdAt: ts(p),
    text: p.text,
    count: praying.get(p.id)?.length ?? 0,
    prayedByMe: byUser(praying.get(p.id), myId),
    answered: !!p.answered,
  }));

  const answers: StudyAnswer[] = (raw.answers ?? []).map((a) => ({
    id: a.id, day: a.day, authorId: a.user, name: a.name, ini: a.ini, color: a.color, text: a.text, shared: !!a.shared,
  }));

  const pgRecs = raw.pgs ?? [];
  const pgRec = pgRecs.find((p) => p.name === user.pg) ?? pgRecs[0];
  const poll = pgRec ? (raw.pg_polls ?? []).find((p) => p.pg === pgRec.id) : undefined;
  const pollVotes = poll ? (raw.pg_poll_votes ?? []).filter((v) => v.poll === poll.id) : [];
  const messages: PGMessage[] = pgRec
    ? (raw.pg_messages ?? [])
        .filter((m) => m.pg === pgRec.id)
        .map((m) => ({ id: m.id, authorId: m.user, name: m.user === myId ? "Você" : m.name, color: m.color, text: m.text, createdAt: ts(m) }))
        .sort((a, b) => a.createdAt - b.createdAt)
    : [];

  const lm = raw.live_moments?.[0];
  const live: LiveMoment | null = lm
    ? {
        id: lm.id,
        kind: lm.kind,
        question: lm.question,
        options: arr(lm.options),
        correctIndex: lm.kind === "quiz" ? lm.correctIndex : undefined,
        status: lm.status,
        pinTop: !!lm.pinTop,
        showResults: !!lm.showResults,
        responses: (raw.live_responses ?? []).map((r) => ({
          userId: r.user,
          option: lm.kind === "enquete" || lm.kind === "quiz" ? r.option : undefined,
          word: r.word || undefined,
          ack: r.ack || undefined,
        })),
        launchedAt: ts(lm),
        endedAt: lm.endedAt ? toMs(lm.endedAt) : undefined,
      }
    : null;

  const read = new Set(arr(me?.readNotifs));
  const joined = me ? ts(me) : 0;
  const notifications: Notification[] = (raw.notifications ?? []).map((n) => ({
    id: n.id, who: n.who, text: n.text, createdAt: ts(n), icon: n.icon || "agenda", color: n.color || "#C8F169", href: n.href || "/",
    // Avisos antigos, de antes de a pessoa entrar, já contam como lidos.
    read: read.has(n.id) || ts(n) < joined,
  }));

  const seen = new Set(arr(me?.storiesSeen));

  return {
    ready,
    needsOnboarding,
    error,
    user,
    posts,
    events,
    classGoing: classEvent?.goingMe ?? false,
    classGoingCount: classEvent?.going ?? 0,
    studyDone: arr(me?.studyDone).filter((k) => k.startsWith(`${licao.number}:`)).map((k) => k.split(":")[1] as LessonDayKey),
    answers,
    prayers,
    prayersWeek,
    pgs: pgRecs.map((p) => p.name),
    pg: {
      id: pgRec?.id ?? "",
      name: pgRec?.name ?? "PG",
      members: pgMembers,
      leader: pgRec?.leader ?? "",
      next: pgRec?.next ?? "",
      nextPlace: pgRec?.nextPlace ?? "",
      messages,
      poll: poll
        ? {
            id: poll.id,
            question: poll.question,
            options: arr(poll.options).map((label, i) => ({ label, votes: pollVotes.filter((v) => v.option === i).length })),
            myVote: pollVotes.find((v) => v.user === myId)?.option,
          }
        : null,
    },
    live,
    notifications,
    stories: STORIES.map((s) => ({ ...s, seen: seen.has(s.id) })),
    myStory: me?.myStory?.text ? me.myStory : undefined,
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
/** Hook: devolve o estado atual e re-renderiza quando ele muda (em qualquer aparelho). */
export function useAppState() {
  return useSyncExternalStore(subscribe, getState);
}

// ---------------------------------------------------------------- conexão: tempo real ou consulta periódica

/** Grupos que a tela aberta usa, e se ela mostra o momento ao vivo. */
let route = "/";
const groupsFor = (p: string): Group[] =>
  p === "/" ? ["feed", "agenda"]
  : p === "/perfil" ? ["feed"]
  : p === "/agenda" || p === "/sabado" ? ["agenda"]
  : p.startsWith("/licao") ? ["answers"]
  : p === "/oracao" ? ["prayers"]
  : p === "/pg" ? ["pg"]
  : p === "/notificacoes" ? ["notifications"]
  : [];
const showsLive = (p: string) => p === "/" || p === "/ao-vivo" || p === "/telao";

async function refreshGroups(groups: Group[]) {
  const results = await Promise.allSettled(groups.map((g) => fetchGroup(g)));
  if (results.some((r) => r.status === "fulfilled" && r.value)) emit();
}

/** Chamado pelo App a cada troca de tela: busca na hora o que a tela nova mostra. */
export function setRoute(pathname: string) {
  route = pathname;
  if (me && ready) refreshGroups([...groupsFor(pathname), ...(showsLive(pathname) ? (["live"] as Group[]) : [])]);
}

let realtimeOk = false;
let tick = 0;

/** Tenta o tempo real do PocketBase. Se o servidor não aceitar, o app consulta periodicamente. */
async function tryRealtime(): Promise<boolean> {
  const topics: [string, Group][] = [
    ["live_moments", "live"], ["live_responses", "live"], ["posts", "feed"], ["amens", "feed"], ["comments", "feed"],
    ["post_votes", "feed"], ["events", "agenda"], ["event_going", "agenda"], ["prayers", "prayers"], ["prayer_praying", "prayers"],
    ["pg_messages", "pg"], ["pg_poll_votes", "pg"], ["answers", "answers"], ["notifications", "notifications"],
  ];
  try {
    await Promise.race([
      Promise.all(topics.map(([c, g]) => pb.collection(c).subscribe("*", () => refreshGroups([g])))),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 6000)),
    ]);
    return true;
  } catch {
    pb.realtime.unsubscribe().catch(() => undefined);
    return false;
  }
}

/** Relógio da consulta periódica (a cada 2,5 s). */
function startPolling(telao = false) {
  setInterval(() => {
    if (document.visibilityState === "hidden") return;
    tick += 1;
    if (telao) {
      if (!realtimeOk) refreshGroups(["live"]);
      return;
    }
    const groups: Group[] = [];
    if (!realtimeOk) {
      if (showsLive(route)) groups.push("live");
      if (tick % 5 === 0) groups.push(...groupsFor(route)); // ~12 s
      if (tick % 12 === 0) groups.push("notifications"); // 30 s
    } else if (tick % 24 === 0) {
      groups.push(...groupsFor(route), "live", "notifications"); // segurança, 60 s
    }
    if (groups.length) refreshGroups([...new Set(groups)]);
    if (tick % 12 === 0) {
      heartbeat();
      refreshCounters();
    }
  }, 2500);
}

const pbDate = (msAgo: number) => new Date(Date.now() - msAgo).toISOString().replace("T", " ");

async function refreshCounters() {
  if (!me) return;
  try {
    const pgName = me.pg || raw.pgs?.[0]?.name || "";
    const [online, prayed, members] = await Promise.all([
      pb.collection("users").getList(1, 1, { filter: pb.filter("lastSeen >= {:t}", { t: pbDate(70_000) }) }),
      pb.collection("prayer_praying").getList(1, 1, { filter: pb.filter("created >= {:t}", { t: pbDate(7 * 86400_000) }) }),
      pb.collection("users").getList(1, 1, { filter: pb.filter("pg = {:p}", { p: pgName }) }),
    ]);
    onlineCount = online.totalItems;
    prayersWeek = prayed.totalItems;
    pgMembers = members.totalItems;
    emit();
  } catch {
    /* sem rede: mantém os números */
  }
}

async function heartbeat() {
  if (!me || document.visibilityState === "hidden") return;
  try {
    me = await pb.collection("users").update(me.id, { lastSeen: new Date().toISOString() });
  } catch {
    /* ignora */
  }
}

function readCreds(): Creds | null {
  try {
    return JSON.parse(localStorage.getItem(CRED_KEY) || "null");
  } catch {
    return null;
  }
}

async function login(creds: Creds) {
  me = (await pb.collection("users").authWithPassword(creds.email, creds.password)).record;
}

let started = false;
async function startSession() {
  if (started || !me) return;
  started = true;
  await Promise.all(ALL_GROUPS.map((g) => fetchGroup(g)));
  ready = true;
  emit();
  heartbeat().then(refreshCounters);
  realtimeOk = await tryRealtime();
  startPolling();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      heartbeat();
      refreshGroups([...groupsFor(route), "live", "notifications"]);
    }
  });
}

/** Abre a sessão deste aparelho. Chamado uma vez ao abrir o app. */
export async function init() {
  const creds = readCreds();
  if (!creds) {
    needsOnboarding = true;
    ready = true;
    emit();
    return;
  }
  try {
    if (pb.authStore.isValid) {
      try {
        me = (await pb.collection("users").authRefresh()).record;
      } catch {
        await login(creds);
      }
    } else {
      await login(creds);
    }
    await startSession();
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 400 || status === 404) {
      // A conta deste aparelho não existe mais no servidor: começa de novo.
      localStorage.removeItem(CRED_KEY);
      pb.authStore.clear();
      needsOnboarding = true;
      ready = true;
    } else {
      error = "Não deu para falar com o servidor da Base. Confira a internet e tente de novo.";
    }
    emit();
  }
}

/** Primeira vez neste aparelho: cria a conta com o nome e o PG. */
export async function createAccount(name: string, pg: string) {
  const creds: Creds = { email: `${uid()}${uid()}@aparelho.base21.app`, password: `${uid()}${uid()}${uid()}` };
  const clean = name.trim();
  await pb.collection("users").create({
    email: creds.email,
    password: creds.password,
    passwordConfirm: creds.password,
    emailVisibility: false,
    name: clean,
    username: clean.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 20),
    pg,
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    bio: "Jovem da Base.",
    studyDone: [],
    storiesSeen: [],
    readNotifs: [],
  });
  localStorage.setItem(CRED_KEY, JSON.stringify(creds));
  await login(creds);
  needsOnboarding = false;
  error = undefined;
  ready = false;
  emit();
  await startSession();
}

/** Lista de PGs para a tela de boas-vindas (pública). */
export async function listPGs(): Promise<string[]> {
  const list = await pb.collection("pgs").getFullList({ sort: "sort" });
  return list.map((p) => p.name);
}

// ---------------------------------------------------------------- utilidades de escrita

function requireMe(): R {
  if (!me) throw new Error("Entre no app primeiro.");
  return me;
}

function friendly(e: unknown): never {
  if (e instanceof Error && !("status" in e)) throw e;
  const status = (e as { status?: number }).status;
  if (status === 0) throw new Error("Sem internet. Tente de novo.");
  throw new Error("Não deu para salvar. Tente de novo.");
}

async function patchMe(data: Record<string, unknown> | FormData) {
  const u = requireMe();
  try {
    me = await pb.collection("users").update(u.id, data);
  } catch (e) {
    friendly(e);
  }
  emit();
}

/** Grava, recarrega os grupos afetados e atualiza a tela. */
async function run(fn: () => Promise<unknown>, ...groups: Group[]) {
  try {
    await fn();
    await Promise.all(groups.map((g) => fetchGroup(g)));
  } catch (e) {
    friendly(e);
  }
  emit();
}

function notify(userId: string | undefined, who: string, text: string, icon: Notification["icon"], href: string) {
  if (!userId || userId === me?.id) return;
  pb.collection("notifications")
    .create({ user: userId, who, text, icon, color: icon === "oracao" ? "#E6C99A" : "#F2EAD9", href })
    .catch(() => undefined);
}

const dataUrlToBlob = async (dataUrl: string) => (await fetch(dataUrl)).blob();

// ---------------------------------------------------------------- jovens no app

/** Jovens com o app aberto agora (vistos no último minuto). */
export function useOnlineCount() {
  const [n, setN] = useState(onlineCount);
  useEffect(() => subscribe(() => setN(onlineCount)), []);
  return Math.max(n, 1);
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
      return () => {
        coordListeners.delete(fn);
      };
    },
    () => coord,
  );
}

// ---------------------------------------------------------------- feed e posts

export const getFeed = (s: AppState = state) => [...s.posts].sort((a, b) => b.createdAt - a.createdAt);

export async function toggleAmem(postId: string) {
  const u = requireMe();
  const mine = raw.amens?.find((a) => a.post === postId && a.user === u.id);
  await run(async () => {
    if (mine) await pb.collection("amens").delete(mine.id);
    else {
      await pb.collection("amens").create({ post: postId, user: u.id });
      notify(raw.posts?.find((p) => p.id === postId)?.author, u.name, "disse amém no seu post", "amem", `/#post-${postId}`);
    }
  }, "feed");
}

export async function toggleSaved(postId: string) {
  const u = requireMe();
  const mine = raw.saves?.find((a) => a.post === postId);
  await run(() => (mine ? pb.collection("saves").delete(mine.id) : pb.collection("saves").create({ post: postId, user: u.id })), "feed");
}

export async function addComment(postId: string, text: string) {
  const t = text.trim();
  if (!t) return;
  const u = requireMe();
  await run(async () => {
    await pb.collection("comments").create({ post: postId, user: u.id, name: u.name, text: t });
    notify(raw.posts?.find((p) => p.id === postId)?.author, u.name, `comentou no seu post: "${t.slice(0, 60)}"`, "amem", `/#post-${postId}`);
  }, "feed");
}

export async function votePostPoll(postId: string, option: number) {
  const u = requireMe();
  await run(() => pb.collection("post_votes").create({ post: postId, user: u.id, option }), "feed");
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
  const u = requireMe();
  const fd = new FormData();
  const fields: Record<string, string> = {
    author: u.id,
    authorName: u.name,
    authorIni: initials(u.name),
    avatarColor: u.avatarColor || "#C8F169",
    pg: input.linkedTo || u.pg,
    tag: input.tag,
    caption: input.caption,
    linkedTo: input.linkedTo,
    audience: input.audience,
    bg: input.image || input.tag === "Enquete" ? "" : "#1F3A2B",
    overlay: !input.image && input.tag === "Versículo" ? input.caption : "",
  };
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  if (input.tag === "Enquete" && input.pollOptions?.length) fd.append("poll", JSON.stringify({ options: input.pollOptions }));
  if (input.image) fd.append("image", await dataUrlToBlob(input.image), "foto.jpg");
  await run(() => pb.collection("posts").create(fd), "feed");
}

// ---------------------------------------------------------------- agenda e classe de sábado

export async function toggleEventGoing(eventId: string) {
  const u = requireMe();
  const mine = raw.event_going?.find((g) => g.event === eventId && g.user === u.id);
  await run(
    () => (mine ? pb.collection("event_going").delete(mine.id) : pb.collection("event_going").create({ event: eventId, user: u.id })),
    "agenda",
  );
}

export async function toggleClassGoing() {
  const ev = raw.events?.find((e) => e.href === "/sabado");
  if (ev) await toggleEventGoing(ev.id);
}

/** Contagem de quem vai à classe deste sábado. */
export const classGoingCount = (s: AppState = state) => s.classGoingCount;

/** Marca presença na classe. Conta no máximo uma vez por dia. */
export async function checkinClass(): Promise<boolean> {
  const u = requireMe();
  const today = isoDate();
  if (u.lastCheckin === today) return false;
  await patchMe({ lastCheckin: today, "saturdays+": 1 });
  return true;
}

export async function inviteFriend() {
  await patchMe({ "invites+": 1 });
}

// ---------------------------------------------------------------- lição

export async function setStudyDone(day: LessonDayKey, done: boolean) {
  const u = requireMe();
  const key = `${licao.number}:${day}`;
  const list = arr(u.studyDone);
  if (done === list.includes(key)) return;
  if (done) await patchMe({ studyDone: [...list, key].slice(-60), "lessonDays+": 1, "studyStreak+": 1 });
  else
    await patchMe({
      studyDone: list.filter((k) => k !== key),
      lessonDays: Math.max(0, (u.lessonDays || 0) - 1),
      studyStreak: Math.max(0, (u.studyStreak || 0) - 1),
    });
}

export async function saveAnswer(day: LessonDayKey, text: string, shared: boolean) {
  const u = requireMe();
  const mine = raw.answers?.find((a) => a.day === day && a.user === u.id);
  const t = text.trim();
  await run(async () => {
    if (!t) {
      if (mine) await pb.collection("answers").delete(mine.id);
      return;
    }
    const data = { lesson: licao.number, day, user: u.id, name: u.name, ini: initials(u.name), color: u.avatarColor, text: t, shared };
    if (mine) await pb.collection("answers").update(mine.id, data);
    else await pb.collection("answers").create(data);
  }, "answers");
}

export async function setVerseMemorized() {
  await patchMe({ verseMemorized: true });
}

export async function postStory(text: string) {
  await patchMe({ myStory: { text, createdAt: Date.now() } });
}

export async function markStorySeen(id: string) {
  const list = arr(requireMe().storiesSeen);
  if (!list.includes(id)) await patchMe({ storiesSeen: [...list, id] });
}

// ---------------------------------------------------------------- oração

export const prayersThisWeek = (s: AppState = state) => s.prayersWeek;

export async function addPrayer(text: string, anonymous: boolean) {
  const t = text.trim();
  if (!t) return;
  const u = requireMe();
  await run(
    () =>
      pb.collection("prayers").create({
        user: anonymous ? "" : u.id,
        name: anonymous ? "Anônimo" : u.name,
        ini: anonymous ? "?" : initials(u.name),
        color: anonymous ? "#BFC9BC" : u.avatarColor,
        pg: anonymous ? "" : u.pg,
        text: t,
        answered: false,
      }),
    "prayers",
  );
}

export async function togglePraying(id: string) {
  const u = requireMe();
  const mine = raw.prayer_praying?.find((p) => p.prayer === id && p.user === u.id);
  await run(async () => {
    if (mine) {
      await pb.collection("prayer_praying").delete(mine.id);
      me = await pb.collection("users").update(u.id, { prayers: Math.max(0, (u.prayers || 0) - 1) });
    } else {
      await pb.collection("prayer_praying").create({ prayer: id, user: u.id });
      me = await pb.collection("users").update(u.id, { "prayers+": 1 });
      notify(raw.prayers?.find((x) => x.id === id)?.user, u.name, "está orando pelo seu pedido", "oracao", "/oracao");
    }
  }, "prayers");
  refreshCounters();
}

export async function toggleAnswered(id: string) {
  const p = raw.prayers?.find((x) => x.id === id);
  if (p) await run(() => pb.collection("prayers").update(id, { answered: !p.answered }), "prayers");
}

// ---------------------------------------------------------------- chat do PG

export async function sendPGMessage(text: string) {
  const t = text.trim();
  const u = requireMe();
  const pgId = state.pg.id;
  if (!t || !pgId) return;
  await run(() => pb.collection("pg_messages").create({ pg: pgId, user: u.id, name: u.name, color: u.avatarColor || "#9FD4B0", text: t }), "pg");
}

export async function votePGPoll(option: number) {
  const u = requireMe();
  const poll = state.pg.poll;
  if (!poll) return;
  const mine = raw.pg_poll_votes?.find((v) => v.poll === poll.id && v.user === u.id);
  await run(async () => {
    if (!mine) await pb.collection("pg_poll_votes").create({ poll: poll.id, user: u.id, option });
    else if (mine.option === option) await pb.collection("pg_poll_votes").delete(mine.id);
    else await pb.collection("pg_poll_votes").update(mine.id, { option });
  }, "pg");
}

// ---------------------------------------------------------------- perfil

export async function updateProfile(
  patch: Partial<Pick<User, "name" | "username" | "pg" | "bio" | "avatarImage" | "coverImage" | "avatarColor">>,
) {
  const fd = new FormData();
  for (const k of ["name", "username", "pg", "bio", "avatarColor"] as const) if (patch[k] !== undefined) fd.append(k, patch[k]!);
  const cur = buildUser();
  for (const [k, field] of [["avatarImage", "avatar"], ["coverImage", "cover"]] as const) {
    const v = patch[k];
    if (v === cur[k]) continue;
    if (v?.startsWith("data:")) fd.append(field, await dataUrlToBlob(v), `${field}.jpg`);
    else if (!v) fd.append(field, "");
  }
  await patchMe(fd);
  refreshCounters();
}

// ---------------------------------------------------------------- notificações

export async function markNotificationRead(id: string) {
  const list = arr(requireMe().readNotifs);
  if (!list.includes(id)) await patchMe({ readNotifs: [...list, id].slice(-200) });
}

export async function markAllNotificationsRead() {
  const list = arr(requireMe().readNotifs);
  await patchMe({ readNotifs: [...new Set([...list, ...state.notifications.map((n) => n.id)])].slice(-200) });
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

export async function launchMoment(draft: MomentDraft) {
  const u = requireMe();
  const question = draft.question.trim() || "[PERGUNTA]";
  const hasOpts = draft.kind === "enquete" || draft.kind === "quiz";
  await run(async () => {
    const current = raw.live_moments?.[0];
    if (current?.status === "live") {
      await pb.collection("live_moments").update(current.id, { status: "ended", endedAt: new Date().toISOString() });
    }
    await pb.collection("live_moments").create({
      kind: draft.kind,
      question,
      options: hasOpts ? draft.options.map((o) => o.trim()).filter(Boolean) : [],
      correctIndex: draft.kind === "quiz" ? draft.correctIndex ?? 0 : 0,
      status: "live",
      pinTop: draft.pinTop,
      showResults: draft.showResults,
      launchedBy: u.id,
    });
    await pb.collection("notifications").create({
      who: "Ao vivo na Base", text: `${KIND_LABEL[draft.kind]}: ${question}`, icon: "aovivo", color: "#D64545", href: "/",
    });
  }, "live", "notifications");
}

export async function endMoment() {
  const m = raw.live_moments?.[0];
  if (m) await run(() => pb.collection("live_moments").update(m.id, { status: "ended", endedAt: new Date().toISOString() }), "live");
}

export const myResponse = (m: LiveMoment | null) => m?.responses.find((r) => r.userId === state.user.id);

export async function respondMoment(r: Omit<LiveResponse, "userId">) {
  const u = requireMe();
  const m = state.live;
  if (!m || m.status !== "live" || myResponse(m)) return;
  const word = r.word?.trim().split(/\s+/)[0]?.slice(0, 24);
  if (r.word !== undefined && !word) return;
  await run(async () => {
    await pb.collection("live_responses").create({ moment: m.id, user: u.id, option: r.option ?? 0, word: word ?? "", ack: !!r.ack });
    if (m.kind === "quiz" && r.option === m.correctIndex) me = await pb.collection("users").update(u.id, { "points+": 10 });
  }, "live");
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
  return { counts, pct, total, interacted: m.responses.length, words: [...words.values()].sort((a, b) => b.n - a.n) };
}

// ---------------------------------------------------------------- telão (sem conta)

/** O telão só lê o momento ao vivo, que é público. Não precisa de conta. */
export async function startTelao() {
  route = "/telao";
  try {
    await fetchGroup("live");
  } catch {
    /* tenta de novo no relógio */
  }
  ready = true;
  emit();
  realtimeOk = await tryRealtime();
  startPolling(true);
}

export { licao };
