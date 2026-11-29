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

/** Roda uma ação e mostra o erro (ex.: sem espaço) num aviso. */
export function attempt(fn: () => void, ok?: string) {
  try {
    fn();
    if (ok) toast(ok);
  } catch (e) {
    toast(e instanceof Error ? e.message : "Não deu para salvar.");
  }
}
