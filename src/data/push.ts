/**
 * App instalado na tela de início e notificações push.
 * No celular, os dois são obrigatórios (ver InstallGate e NotifGate).
 */
import { call } from "./api";

const ua = () => navigator.userAgent || "";
export const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(ua());
export const isMobile = () => isIOS() || isAndroid();
/** Navegador dentro do Instagram, Facebook etc. (não instala app). */
export const isInAppBrowser = () => /Instagram|FBAN|FBAV|Line\/|TikTok/i.test(ua());

/** Está aberto pelo ícone da tela de início (app instalado)? */
export function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/** Evento de instalação do Android/Chrome, guardado em main.tsx. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export const getInstallPrompt = () => (window as unknown as { __bip?: InstallEvent }).__bip ?? null;

export const pushSupported = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
export const notifPermission = (): NotificationPermission | "unsupported" => (pushSupported() ? Notification.permission : "unsupported");

function keyToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Inscreve este aparelho no push e manda a inscrição para o servidor. */
export async function syncPushSubscription() {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const key = await call<string | null>("pushKey");
  if (!key) return false; // servidor sem chaves (modo demo)
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) });
  await call("pushSubscribe", { subscription: sub.toJSON() });
  return true;
}

/** Pede a permissão (precisa ser num toque da pessoa) e inscreve. */
export async function enablePush(): Promise<NotificationPermission | "unsupported"> {
  if (!pushSupported()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm === "granted") {
    try {
      await syncPushSubscription();
    } catch {
      /* a permissão já foi dada; a inscrição tenta de novo na próxima abertura */
    }
  }
  return perm;
}
