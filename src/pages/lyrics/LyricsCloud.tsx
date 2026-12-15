import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { callServer, onTopics } from "../../data/store";
import { getIdentity } from "../../data/api";
import { LyricsRemote, PinEntry } from "./LyricsRemote";
import type { Command, PhoneView } from "./types";

/**
 * /r/:sala — controle do Base Lyrics pela internet (de qualquer lugar).
 * Entra com o PIN do programa; a liderança com a tag telao entra sem PIN.
 * O comando vai para a nuvem e o notebook busca em alguns décimos de segundo.
 */
type Session = { screenId: string; token: string; role: "operador" | "lider"; name: string };
const keyOf = (code: string) => `baselyrics:sala:${code}`;

export default function LyricsCloud() {
  const { code = "" } = useParams();
  const [sess, setSess] = useState<Session | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(keyOf(code)) || "null");
    } catch {
      return null;
    }
  });
  const [view, setView] = useState<PhoneView | null>(null);
  const [online, setOnline] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const join = async (pin?: string) => {
    setBusy(true);
    setErr("");
    try {
      const s = await callServer<Session>("lyricsJoin", { code, pin });
      localStorage.setItem(keyOf(code), JSON.stringify(s));
      setSess(s);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(async () => {
    if (!sess) return;
    try {
      const r = await callServer<{ mirror: PhoneView | null; online: boolean }>("lyricsView", { screenId: sess.screenId, token: sess.token });
      setView(r.mirror);
      setOnline(r.online);
    } catch (e) {
      if ((e as { status?: number }).status === 401) {
        localStorage.removeItem(keyOf(code));
        setSess(null);
      }
    }
  }, [sess, code]);

  useEffect(() => {
    document.title = "Controle · Base Lyrics";
    if (!sess) return;
    load();
    const off = onTopics((t) => (t.includes("*") || t.includes("screens")) && load());
    const iv = setInterval(load, 10_000);
    return () => {
      off();
      clearInterval(iv);
    };
  }, [sess, load]);

  const send = async (cmd: Command) => {
    if (!sess) return { ok: false, error: "Entre com o PIN." };
    try {
      await callServer("lyricsCmd", { screenId: sess.screenId, token: sess.token, cmd });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  };

  if (!sess)
    return (
      <div>
        <PinEntry where={`sala ${code}`} connected={!busy} error={err} onPin={(pin) => join(pin)} />
        {getIdentity() && (
          <div className="lr" style={{ minHeight: 0, paddingTop: 0, paddingBottom: 40 }}>
            <button type="button" className="lr-big" onClick={() => join()} disabled={busy}>Entrar com a minha conta da liderança</button>
          </div>
        )}
      </div>
    );
  if (!view)
    return <PinEntry where={`sala ${code}`} connected busy error="" onPin={() => undefined} />;
  return <LyricsRemote view={{ ...view, online }} role={sess.role} connected={online} via="internet" send={send} />;
}
