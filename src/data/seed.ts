import type { Story, User } from "../types";
import { licao } from "./licao";

/**
 * Dados fixos do app. A agenda, os PGs e os posts ficam no servidor;
 * os iniciais são criados por shared/core.js (ensureSeed).
 */

/** Stories fixos do topo do feed. */
export const STORIES: Omit<Story, "seen">[] = [
  { id: "s-base", label: "Base 21", ini: "B", bg: "#C8F169", title: "BASE 21", text: "Sábado, 9h, Escola Sabatina. Traz um amigo!", href: "/sabado" },
  { id: "s-licao", label: "Lição", ini: "L", bg: "#9FD4B0", title: `LIÇÃO ${licao.number}`, text: licao.title, href: "/licao" },
  { id: "s-pgs", label: "PGs", ini: "PG", bg: "#E6C99A", title: "PGS", text: "Encontre o seu pequeno grupo e veja o próximo encontro.", href: "/pg" },
  { id: "s-missao", label: "Missão", ini: "M", bg: "#BFC9BC", title: "MISSÃO", text: "[Projeto missionário da Base]" },
];

export const AVATAR_COLORS = ["#C8F169", "#9FD4B0", "#E6C99A", "#F2EAD9", "#BFC9BC"];

/** Perfil vazio, usado enquanto os dados carregam. */
export const EMPTY_USER: User = {
  id: "",
  name: "",
  username: "",
  pg: "",
  bio: "",
  avatarColor: "#C8F169",
  lessonDays: 0,
  studyStreak: 0,
  saturdays: 0,
  prayers: 0,
  points: 0,
  invites: 0,
  verseMemorized: false,
  quarterComplete: false,
  rootPodiums: 0,
};
