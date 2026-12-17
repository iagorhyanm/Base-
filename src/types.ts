export type PostTag = "Aviso" | "Testemunho" | "Versículo" | "Enquete" | "Foto";

export interface User {
  id: string;
  name: string;
  username: string;
  pg: string;
  bio: string;
  avatarColor: string;
  avatarImage?: string;
  coverImage?: string;
  /** Dias de lição estudados (total). */
  lessonDays: number;
  /** Dias seguidos estudando a lição. */
  studyStreak: number;
  /** Sábados seguidos na classe. */
  saturdays: number;
  /** Data (AAAA-MM-DD) do último "Marcar presença". */
  lastCheckin?: string;
  prayers: number;
  points: number;
  invites: number;
  verseMemorized: boolean;
  quarterComplete: boolean;
  rootPodiums: number;
  email: string;
  phone: string;
  city: string;
  bairro: string;
  /** "adventista" ou "visita" */
  religion: string;
  /** Permissões que as tags da conta dão (ver PERMS em shared/core.js). */
  perms: string[];
  tags: { id: string; name: string; color: string }[];
  /** Cargo pelas tags de sistema (diretor, coordenador, professor ou jovem). */
  cargo: "diretor" | "coordenador" | "professor" | "jovem";
}

export interface Comment {
  id: string;
  /** Conta de quem comentou (para a foto e o link do perfil). */
  authorId?: string;
  name: string;
  text: string;
}

export interface PollOption {
  label: string;
  votes: number;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorIni: string;
  avatarColor: string;
  pg: string;
  createdAt: number;
  tag: PostTag;
  /** Imagem enviada (data URL) ou só uma cor de fundo com texto por cima. */
  image?: string;
  bg?: string;
  overlay?: string;
  caption: string;
  amem: number;
  amemByMe: boolean;
  saved: boolean;
  comments: Comment[];
  poll?: { options: PollOption[]; myVote?: number };
  linkedTo?: string;
  audience: string;
}

export type EventKind = "sabado" | "pg" | "evento";

export interface Event {
  id: string;
  /** 0 = domingo ... 6 = sábado */
  weekday: number;
  time: string;
  kind: EventKind;
  kindLabel: string;
  title: string;
  place: string;
  going: number;
  goingMe: boolean;
  color: string;
  href?: string;
}

export type LessonDayKey = "sabado" | "domingo" | "segunda" | "terca" | "quarta" | "quinta";

export interface LessonDay {
  key: LessonDayKey;
  name: string;
  /** 0 = domingo ... 6 = sábado */
  weekday: number;
  title: string;
  reading: string;
  text: string;
  question: string;
}

export interface Lesson {
  quarter: string;
  number: string;
  title: string;
  dates: string;
  verse: string;
  verseRef: string;
  teacher: string;
  room: string;
  discussion: string[];
  days: LessonDay[];
}

export interface StudyAnswer {
  id: string;
  day: LessonDayKey;
  authorId: string;
  name: string;
  ini: string;
  color: string;
  text: string;
  shared: boolean;
}

export interface PrayerRequest {
  id: string;
  authorId: string;
  name: string;
  ini: string;
  color: string;
  pg?: string;
  createdAt: number;
  text: string;
  count: number;
  prayedByMe: boolean;
  answered: boolean;
}

export interface PGMessage {
  id: string;
  authorId: string;
  name: string;
  color: string;
  text: string;
  createdAt: number;
}

export type LiveKind = "enquete" | "quiz" | "pergunta" | "aviso" | "oracao";

export interface LiveResponse {
  userId: string;
  option?: number;
  word?: string;
  ack?: boolean;
}

export interface LiveMoment {
  id: string;
  kind: LiveKind;
  question: string;
  options: string[];
  correctIndex?: number;
  status: "live" | "ended";
  pinTop: boolean;
  showResults: boolean;
  responses: LiveResponse[];
  launchedAt: number;
  endedAt?: number;
  /** Envelope de oração: coleta -> sorteio -> revelacao. */
  phase: "coleta" | "sorteio" | "revelacao" | null;
  prayer: PrayerLive | null;
}

/** Pedido recebido no sorteio do Envelope de oração. */
export interface PrayerDraw {
  id: string;
  momentId: string;
  phase: "coleta" | "sorteio" | "revelacao";
  receivedAt: number;
  text: string;
  scratchedAt: number | null;
  author: { id: string; nickname: string; pg: string; avatarColor: string; avatarUrl?: string } | null;
  anonymous: boolean;
}

/** Estado do envelope no momento ao vivo atual. */
export interface PrayerLive {
  letters: number;
  visible: number;
  drawn: number;
  scratched: number;
  sent: boolean;
  draw: PrayerDraw | null;
  /** Hora do sorteio e hora em que o pedido chega no celular (fim da animação do telão). */
  drawnAt?: number | null;
  revealAt?: number | null;
  list?: { id: string; text: string; hidden: boolean }[];
}

/** Jogo do Base Root em andamento (para o convite). */
export interface RootActive {
  id: string;
  title: string;
  code: string;
  status: "lobby" | "question" | "result" | "leaderboard" | "podium";
  index: number;
}

export interface Notification {
  id: string;
  who: string;
  text: string;
  createdAt: number;
  icon: "agenda" | "oracao" | "amem" | "licao" | "aovivo" | "root";
  color: string;
  href: string;
  read: boolean;
}

export interface Story {
  id: string;
  label: string;
  ini: string;
  bg: string;
  title: string;
  text: string;
  href?: string;
  seen: boolean;
}

export interface AppState {
  /** Já carregou os dados do servidor. */
  ready: boolean;
  /** Este aparelho ainda não tem conta: mostra a tela de boas-vindas. */
  needsOnboarding: boolean;
  /** Falha ao falar com o servidor (mensagem para o usuário). */
  error?: string;
  user: User;
  posts: Post[];
  events: Event[];
  classGoing: boolean;
  classGoingCount: number;
  studyDone: LessonDayKey[];
  answers: StudyAnswer[];
  prayers: PrayerRequest[];
  prayersWeek: number;
  live: LiveMoment | null;
  notifications: Notification[];
  stories: Story[];
  myStory?: { text: string; createdAt: number };
  myDraws: PrayerDraw[];
  rootActive: RootActive | null;
}
