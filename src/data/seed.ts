import type { User } from "../types";

/**
 * Valores fixos do app. Agenda, posts, stories e tags ficam no servidor;
 * os iniciais são criados por shared/core.js (ensureSeed / ensureBasics).
 */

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
  email: "",
  phone: "",
  city: "",
  bairro: "",
  religion: "",
  perms: [],
  tags: [],
};
