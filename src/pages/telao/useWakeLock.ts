import { useEffect } from "react";

/** Mantém a tela acesa (Wake Lock API, onde houver). Volta a pedir quando a aba reaparece. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const ask = async () => {
      try {
        if (document.visibilityState === "visible" && alive) lock = await navigator.wakeLock.request("screen");
      } catch {
        /* sem permissão ou sem bateria: segue sem */
      }
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => undefined);
    };
  }, [on]);
}
