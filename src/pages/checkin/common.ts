import QRCode from "qrcode";

export type CodeStatus = "rascunho" | "agendado" | "no_ar" | "encerrado";

export interface CheckinCode {
  id: string;
  name: string;
  points: number;
  lat: number;
  lng: number;
  radius: number;
  placeLabel: string;
  startsAt: number;
  endsAt: number;
  oncePerPerson: boolean;
  rotate: boolean;
  lateAfter: number | null;
  latePoints: number | null;
  draft: boolean;
  status: CodeStatus;
  count: number;
}

export interface Attempt {
  id: string;
  device?: string;
  name: string;
  at: number;
  result: "ok" | "longe" | "fora_do_horario" | "repetido" | "qr_expirado";
  points: number;
  distance: number | null;
}

export const STATUS: Record<CodeStatus, { label: string; bg: string }> = {
  rascunho: { label: "Rascunho", bg: "#BFC9BC" },
  agendado: { label: "Agendado", bg: "#E6C99A" },
  no_ar: { label: "No ar", bg: "#C8F169" },
  encerrado: { label: "Encerrado", bg: "#BFC9BC" },
};

export const RESULTADO: Record<Attempt["result"], string> = {
  ok: "Check-in feito",
  longe: "Longe do local",
  fora_do_horario: "Fora do horário",
  repetido: "Repetido",
  qr_expirado: "QR expirado",
};

/** Local padrão do mapa (Marabá). A liderança arrasta o pino para o lugar certo. */
export const LOCAL_PADRAO = { lat: -5.3686, lng: -49.1179 };

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const hora = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, "0") : ""}`;
};
export const diaCurto = (t: number) => {
  const d = new Date(t);
  return `${DIAS[d.getDay()]} ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const resumoHorario = (c: Pick<CheckinCode, "startsAt" | "endsAt">) => `${diaCurto(c.startsAt)} · ${hora(c.startsAt)}–${hora(c.endsAt)}`;

/** Valores de <input type="date"> e <input type="time"> no fuso do aparelho. */
export const toDateInput = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const toTimeInput = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
export const fromInputs = (date: string, time: string) => new Date(`${date}T${time || "00:00"}:00`).getTime();

/** Desenha o QR Code (alto contraste, cores da Base). */
export const qrDataUrl = (text: string, size = 900) =>
  QRCode.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0E1A14", light: "#F2EAD9" } });

/** Distância legível: "uns 2,3 km" ou "uns 350 m". */
export const distanciaTexto = (m: number) => (m >= 1000 ? `uns ${(m / 1000).toFixed(1).replace(".", ",")} km` : `uns ${Math.round(m / 10) * 10} m`);
