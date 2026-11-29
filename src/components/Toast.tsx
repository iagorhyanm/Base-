import { useEffect, useState } from "react";

const EVENT = "base21:toast";

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener(EVENT, on);
    return () => {
      window.removeEventListener(EVENT, on);
      clearTimeout(t);
    };
  }, []);
  return (
    <div aria-live="polite" role="status">
      {msg && <div className="toast">{msg}</div>}
    </div>
  );
}

const fail = (e: unknown) => toast(e instanceof Error ? e.message : "Não deu para salvar.");

/** Roda uma ação (que pode ser assíncrona) e mostra o erro num aviso. */
export function attempt(fn: () => unknown, ok?: string): Promise<boolean> {
  try {
    return Promise.resolve(fn()).then(
      () => {
        if (ok) toast(ok);
        return true;
      },
      (e) => {
        fail(e);
        return false;
      },
    );
  } catch (e) {
    fail(e);
    return Promise.resolve(false);
  }
}
