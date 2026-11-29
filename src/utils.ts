import type { LessonDayKey } from "./types";
import { licao } from "./data/licao";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.replace(/[^\p{L}\p{N}]/gu, "")[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** Posição do dia na semana da lição: sábado = 0 ... quinta = 5, sexta = 6. */
export const lessonWeekIndex = (d = new Date()) => (d.getDay() + 1) % 7;

/** Dia da lição de hoje, ou null na sexta (não tem estudo). */
export const todayLessonKey = (d = new Date()): LessonDayKey | null =>
  licao.days.find((day) => day.weekday === d.getDay())?.key ?? null;

export const isoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONGOS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Próximo sábado (ou hoje, se for sábado). */
export const nextSaturday = (d = new Date()) => {
  const r = new Date(d);
  r.setDate(r.getDate() + ((6 - r.getDay() + 7) % 7));
  return r;
};

export const shortDate = (d: Date) => `${d.getDate()} ${MESES[d.getMonth()]}`;

export const timeAgo = (ts: number) => {
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
};

export const clock = (ts: number) => {
  const d = new Date(ts);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Reduz uma imagem para caber no localStorage (JPEG, lado maior = max). */
export const resizeImage = (file: File, max = 1080, quality = 0.8): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
