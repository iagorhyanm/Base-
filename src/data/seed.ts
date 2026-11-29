import type { AppState, LessonDayKey } from "../types";
import { licao } from "./licao";
import { lessonWeekIndex } from "../utils";

export const ME = "me";

const HORA = 3600_000;
const DIA = 24 * HORA;

/** Quantos jovens "de exemplo" contam como online no Painel Ao Vivo. */
export const JOVENS_DE_EXEMPLO = 30;

export function createSeed(): AppState {
  const now = Date.now();
  const hoje = lessonWeekIndex();
  // Dias da lição anteriores a hoje já vêm marcados como estudados.
  const studyDone: LessonDayKey[] = licao.days.filter((_, i) => i < Math.min(hoje, 6)).map((d) => d.key);

  return {
    version: 1,
    user: {
      id: ME,
      name: "[SEU NOME]",
      username: "usuario",
      pg: "PG Norte",
      bio: "Jovem da Base desde [ANO].",
      avatarColor: "#C8F169",
      lessonDays: 12,
      studyStreak: 12,
      saturdays: 34,
      prayers: 87,
      points: 0,
      invites: 0,
      verseMemorized: false,
      quarterComplete: true,
    },
    posts: [
      {
        id: "p1",
        authorId: "base",
        authorName: "Base 21",
        authorIni: "B",
        avatarColor: "#C8F169",
        pg: "Oficial",
        createdAt: now - 2 * HORA,
        tag: "Aviso",
        bg: "#1F3A2B",
        overlay: "SÁBADO É\nDIA DE BASE",
        caption: "Traz um amigo que ainda não conhece a Base. Tem lugar pra todo mundo.",
        amem: 128,
        amemByMe: false,
        saved: false,
        comments: [
          { id: "c1", name: "Pedro", text: "Vou levar o Gabriel!" },
          { id: "c2", name: "Lu", text: "Bora, galera" },
        ],
        audience: "Toda a Base",
      },
      {
        id: "p2",
        authorId: "ana",
        authorName: "Ana Clara",
        authorIni: "AC",
        avatarColor: "#F2EAD9",
        pg: "PG Norte",
        createdAt: now - 5 * HORA,
        tag: "Testemunho",
        bg: "#2A3D33",
        overlay: "[FOTO DO PG]",
        caption: "Noite de louvor na casa da Ju. Deus é bom demais!",
        amem: 76,
        amemByMe: false,
        saved: false,
        comments: [{ id: "c3", name: "Ju", text: "Que noite!" }],
        audience: "Toda a Base",
      },
      {
        id: "p3",
        authorId: "pedro",
        authorName: "Pedro",
        authorIni: "PE",
        avatarColor: "#E6C99A",
        pg: "PG Sul",
        createdAt: now - 1 * DIA,
        tag: "Versículo",
        bg: "#3D5A47",
        overlay: "[VERSÍCULO]",
        caption: "Esse verso me acompanhou a semana toda.",
        amem: 54,
        amemByMe: false,
        saved: false,
        comments: [],
        audience: "Toda a Base",
      },
    ],
    events: [
      {
        id: "e1", weekday: 6, time: "9h", kind: "sabado", kindLabel: "Escola Sabatina",
        title: "Classe da Base Jovem", place: "Comunidade 21 · [SALA DA BASE]", going: 32, goingMe: false,
        color: "#C8F169", href: "/sabado",
      },
      {
        id: "e2", weekday: 3, time: "20h", kind: "pg", kindLabel: "PG",
        title: "PG Norte", place: "Casa da Ju · [BAIRRO]", going: 18, goingMe: false, color: "#9FD4B0", href: "/pg",
      },
      {
        id: "e3", weekday: 0, time: "16h", kind: "evento", kindLabel: "Evento",
        title: "Resenha + Futebol", place: "[QUADRA]", going: 37, goingMe: false, color: "#E6C99A",
      },
      {
        id: "e4", weekday: 5, time: "18h", kind: "sabado", kindLabel: "Pôr do sol",
        title: "Recepção do sábado", place: "[LOCAL]", going: 21, goingMe: false, color: "#F2EAD9",
      },
    ],
    classGoing: false,
    classGoingBase: 32,
    studyDone,
    answers: licao.days.flatMap((d) => [
      { id: `a-${d.key}-1`, day: d.key, authorId: "ana", name: "Ana Clara", ini: "AC", color: "#F2EAD9", text: "[Resposta de um jovem da classe]", shared: true },
      { id: `a-${d.key}-2`, day: d.key, authorId: "pedro", name: "Pedro", ini: "PE", color: "#E6C99A", text: "[Resposta de outro jovem da classe]", shared: true },
    ]),
    prayers: [
      {
        id: "o1", authorId: "anon", name: "Anônimo", ini: "?", color: "#BFC9BC", createdAt: now - 1 * HORA,
        text: "Pela minha família, que estamos passando por um momento difícil em casa.", count: 23, prayedByMe: false, answered: false,
      },
      {
        id: "o2", authorId: "lucas", name: "Lucas M.", ini: "LM", color: "#9FD4B0", pg: "PG Sul", createdAt: now - 3 * HORA,
        text: "Entrevista de emprego na segunda. Orem pra eu ir em paz!", count: 41, prayedByMe: false, answered: false,
      },
      {
        id: "o3", authorId: "rafa", name: "Rafa", ini: "RA", color: "#F2EAD9", createdAt: now - 2 * DIA,
        text: "Passei no vestibular! Obrigado a todos que oraram comigo.", count: 88, prayedByMe: false, answered: true,
      },
    ],
    prayersWeekBase: 312,
    pg: {
      name: "PG Norte",
      members: 14,
      leader: "[NOME]",
      next: "Quarta, 20h|na casa da Ju · tema: João 4",
      messages: [
        { id: "m1", authorId: "ju", name: "Ju", color: "#9FD4B0", text: "Galera, confirmado amanhã aqui em casa! Tragam a Bíblia", createdAt: now - 3 * HORA },
        { id: "m2", authorId: "pedro", name: "Pedro", color: "#E6C99A", text: "Bora! Levo o violão", createdAt: now - 3 * HORA + 120_000 },
        { id: "m3", authorId: ME, name: "Você", color: "#C8F169", text: "Tô dentro. Posso levar o Gabriel? Ele quer conhecer", createdAt: now - 2 * HORA },
        { id: "m4", authorId: "ju", name: "Ju", color: "#9FD4B0", text: "Claro!! Todo mundo é bem-vindo", createdAt: now - 2 * HORA + 60_000 },
      ],
      poll: {
        question: "Lanche de quarta: quem traz o quê?",
        options: [
          { label: "Refri", votes: 4 },
          { label: "Salgado", votes: 6 },
          { label: "Bolo", votes: 2 },
        ],
      },
    },
    live: null,
    notifications: [
      { id: "n1", who: "Base Jovem", text: "Escola Sabatina sábado às 9h. Te vejo lá?", createdAt: now - 1 * HORA, icon: "agenda", color: "#C8F169", href: "/sabado", read: false },
      { id: "n2", who: "23 pessoas", text: "estão orando pelo seu pedido", createdAt: now - 3 * HORA, icon: "oracao", color: "#E6C99A", href: "/oracao", read: false },
      { id: "n3", who: "Ana Clara", text: "e mais 12 disseram amém no seu post", createdAt: now - 6 * HORA, icon: "amem", color: "#F2EAD9", href: "/#post-p2", read: true },
      { id: "n4", who: `Lição ${licao.number}`, text: "o estudo de hoje já está disponível", createdAt: now - 2 * DIA, icon: "licao", color: "#9FD4B0", href: "/licao/hoje", read: true },
      { id: "n5", who: "Lição", text: "não quebre sua sequência de 12 dias de estudo", createdAt: now - 3 * DIA, icon: "licao", color: "#C8F169", href: "/licao", read: true },
    ],
    stories: [
      { id: "s-base", label: "Base 21", ini: "B", bg: "#C8F169", title: "BASE 21", text: "Sábado, 9h, Escola Sabatina. Traz um amigo!", href: "/sabado", seen: false },
      { id: "s-licao", label: "Lição", ini: "L", bg: "#9FD4B0", title: `LIÇÃO ${licao.number}`, text: licao.title, href: "/licao", seen: false },
      { id: "s-pgs", label: "PGs", ini: "PG", bg: "#E6C99A", title: "PG NORTE", text: "Quarta, 20h, na casa da Ju. Tema: João 4.", href: "/pg", seen: false },
      { id: "s-missao", label: "Missão", ini: "M", bg: "#BFC9BC", title: "MISSÃO", text: "[Projeto missionário da Base]", seen: true },
    ],
  };
}
