import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { Sparks } from "./Sparks";

type Props =
  | { mode: "write"; onSend: (text: string) => Promise<void>; onSent: () => void; children?: React.ReactNode }
  | { mode: "read"; text: string; onOpen?: () => void; children?: React.ReactNode };

/**
 * Envelope 3D. Ao tocar: o selo racha, a aba gira e o papel sobe.
 * - write: o papel tem o campo do pedido; ao enviar, fecha, carimba e sai voando.
 * - read: chega girando de longe e, ao abrir, mostra o pedido recebido.
 */
export function Envelope(props: Props) {
  const [open, setOpen] = useState(false);
  const [stamp, setStamp] = useState(false);
  const [fly, setFly] = useState(false);
  const [arrive, setArrive] = useState(props.mode === "read");
  const [burst, setBurst] = useState(0);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (arrive) later(() => { setArrive(false); setBurst((b) => b + 1); }, 1200);
    // Só na montagem: a chegada acontece uma vez.
  }, []);

  const doOpen = () => {
    if (open || fly) return;
    setOpen(true);
    setArrive(false);
    later(() => setBurst((b) => b + 1), 250);
    if (props.mode === "read") props.onOpen?.();
  };

  const send = async () => {
    if (props.mode !== "write" || sending) return;
    if (!text.trim()) {
      setErr("Escreva seu pedido primeiro");
      return;
    }
    setErr("");
    setSending(true);
    try {
      await props.onSend(text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu para enviar.");
      setSending(false);
      return;
    }
    setOpen(false);
    later(() => setStamp(true), 900);
    later(() => { setStamp(false); setFly(true); setBurst((b) => b + 1); }, 1400);
    later(() => props.onSent(), 2500);
  };

  const cls = `env${open ? " open" : ""}${fly ? " fly" : ""}${arrive ? " arrive" : ""}${stamp ? " stamp" : ""}`;
  return (
    <>
      <div className="stage3d">
        <div className={`glow${open ? " on" : ""}`} aria-hidden="true" style={{ position: "absolute", left: "50%", top: "40%", width: 300, height: 300, margin: "-150px 0 0 -150px", borderRadius: 150, background: "radial-gradient(circle, rgba(200,241,105,0.32) 0%, rgba(200,241,105,0) 65%)" }} />
        <div className={`env-shadow${fly ? " away" : ""}`} aria-hidden="true" style={{ position: "absolute", bottom: 22, left: "50%", width: 230, height: 24, marginLeft: -115, borderRadius: "50%", background: "rgba(0,0,0,0.5)", filter: "blur(9px)" }} />
        <Sparks trigger={burst} />
        <div className={`envwrap${open ? " still" : ""}`}>
          <div className={cls}>
            <div style={{ position: "absolute", inset: 0, background: "#9C7C45", borderRadius: 10, boxShadow: "inset 0 0 0 6px #A8884F, inset 0 18px 30px rgba(0,0,0,0.35)" }} />
            <div className="letter paper-lines" style={{ position: "absolute", left: 14, bottom: 10, width: 232, height: 150, borderRadius: 6, padding: 12, zIndex: 2, boxShadow: "0 -6px 18px rgba(0,0,0,0.18)" }}>
              {props.mode === "write" ? (
                <>
                  <label htmlFor="pedido-envelope" style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#854F0B", marginBottom: 6 }}>Seu pedido (anônimo)</label>
                  <textarea
                    id="pedido-envelope"
                    value={text}
                    maxLength={600}
                    tabIndex={open ? 0 : -1}
                    onChange={(e) => { setText(e.target.value); setErr(""); }}
                    placeholder="Escreva aqui seu pedido de oração..."
                    aria-invalid={!!err}
                    aria-describedby={err ? "pedido-erro" : undefined}
                    style={{ width: "100%", height: 72, resize: "none", padding: 8, borderRadius: 8, border: "1px solid #D3B98A", background: "#FAF3E4", color: "#412402", fontSize: 14 }}
                  />
                </>
              ) : (
                <>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#854F0B", marginBottom: 6 }}>Você vai orar por este pedido</div>
                  <div style={{ fontSize: 14, lineHeight: 1.4, color: "#412402", maxHeight: 100, overflow: "auto" }}>“{props.text}”</div>
                </>
              )}
            </div>
            <div className="flap">
              <div className="f" style={{ background: "linear-gradient(180deg, #EDD3A2 0%, #D9B77A 100%)" }} />
              <div className="f fb" style={{ background: "repeating-linear-gradient(45deg, #B08F55 0 6px, #A68449 6px 12px)" }} />
            </div>
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(175deg, #F0D9AE 0%, #E2C38E 55%, #D4B07A 100%)", clipPath: "polygon(0 0, 50% 58%, 100% 0, 100% 100%, 0 100%)", borderRadius: 10, zIndex: 3 }} />
            <div aria-hidden="true" style={{ position: "absolute", inset: 0, clipPath: "polygon(0 100%, 50% 52%, 100% 100%)", background: "rgba(120,85,30,0.12)", borderRadius: 10, zIndex: 3 }} />
            <div className="seal" style={{ position: "absolute", left: "50%", top: "52%", width: 48, height: 48, margin: "-24px 0 0 -24px", zIndex: 5 }}>
              <span className="sh l" style={{ position: "absolute", inset: 0, borderRadius: 24, background: "radial-gradient(circle at 35% 30%, #6FA33A 0%, #3B6D11 55%, #27500A 100%)", clipPath: "polygon(0 0, 54% 0, 44% 32%, 58% 56%, 46% 100%, 0 100%)" }} />
              <span className="sh r" style={{ position: "absolute", inset: 0, borderRadius: 24, background: "radial-gradient(circle at 35% 30%, #6FA33A 0%, #3B6D11 55%, #27500A 100%)", clipPath: "polygon(54% 0, 100% 0, 100% 100%, 46% 100%, 58% 56%, 44% 32%)" }} />
              <span className="ic" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#EAF3DE" }}>
                <Heart size={22} aria-hidden="true" />
              </span>
            </div>
            {!open && !fly && (
              <button type="button" onClick={doOpen} aria-label="Abrir envelope" style={{ position: "absolute", inset: 0, zIndex: 6, border: 0, background: "transparent", borderRadius: 10 }} />
            )}
          </div>
        </div>
      </div>
      {props.children}
      {props.mode === "write" && open && !fly && (
        <button type="button" className="pill dark" style={{ minHeight: 48 }} disabled={sending} onClick={send}>
          {sending ? "Enviando..." : "Fechar envelope e enviar"}
        </button>
      )}
      {err && <div id="pedido-erro" role="alert" style={{ fontSize: 13, fontWeight: 600, color: "#A32D2D" }}>{err}</div>}
    </>
  );
}
