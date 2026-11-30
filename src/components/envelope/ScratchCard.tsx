import { useEffect, useRef, useState } from "react";
import { Hand } from "lucide-react";
import { Sparks } from "./Sparks";

const W = 240;
const H = 110;

/**
 * Raspadinha: o dourado sai no traço do dedo (pincel redondo).
 * Com ~50% raspado, o resto some sozinho e chama onReveal.
 */
export function ScratchCard({ revealed, onReveal, children }: { revealed: boolean; onReveal: () => void; children: React.ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const lastBuzz = useRef(0);
  const [cleared, setCleared] = useState(revealed);
  const [burst, setBurst] = useState(0);
  const [started, setStarted] = useState(false);
  const done = useRef(revealed);

  useEffect(() => {
    const c = canvas.current;
    if (!c || revealed) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    const g = ctx.createLinearGradient(0, 0, W, H);
    [["#B8902E", 0], ["#E8C766", 0.22], ["#FFF1B8", 0.36], ["#D9AE45", 0.52], ["#A8801F", 0.7], ["#E8C766", 0.88], ["#C99E38", 1]].forEach(([c2, o]) => g.addColorStop(o as number, c2 as string));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // brilho granulado
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.25})`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
    }
  }, [revealed]);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  const scratch = (p: { x: number; y: number }) => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 30;
    ctx.beginPath();
    const from = last.current ?? p;
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    last.current = p;
    const now = Date.now();
    if (now - lastBuzz.current > 120) {
      lastBuzz.current = now;
      try {
        navigator.vibrate?.(8);
      } catch {
        /* sem suporte */
      }
    }
  };

  const check = () => {
    if (done.current) return;
    const c = canvas.current!;
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4 * 8) {
      total++;
      if (data[i] < 40) clear++;
    }
    if (clear / total >= 0.5) {
      done.current = true;
      setCleared(true);
      setBurst((b) => b + 1);
      onReveal();
    }
  };

  return (
    <div style={{ position: "relative", width: W, height: H, alignSelf: "center", borderRadius: 12, overflow: "hidden", background: "#EAF3DE", userSelect: "none" }}>
      <div style={{ position: "absolute", inset: 0 }} aria-live="polite">{children}</div>
      {!revealed && (
        <canvas
          ref={canvas}
          role="img"
          aria-label="Área dourada da raspadinha. Raspe com o dedo para descobrir quem escreveu."
          style={{ position: "absolute", inset: 0, width: W, height: H, touchAction: "none", cursor: "crosshair", transition: "opacity 0.6s", opacity: cleared ? 0 : 1, pointerEvents: cleared ? "none" : "auto" }}
          onPointerDown={(e) => {
            drawing.current = true;
            last.current = null;
            setStarted(true);
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            scratch(pos(e));
          }}
          onPointerMove={(e) => drawing.current && scratch(pos(e))}
          onPointerUp={() => {
            drawing.current = false;
            last.current = null;
            check();
          }}
          onPointerCancel={() => {
            drawing.current = false;
            check();
          }}
        />
      )}
      {!revealed && !started && !cleared && (
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, pointerEvents: "none", color: "#5C3F05" }}>
          <Hand size={26} />
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 15, letterSpacing: 1 }}>RASPE AQUI</span>
        </div>
      )}
      {!revealed && !cleared && (
        <button type="button" className="sr-only" onClick={() => { done.current = true; setCleared(true); onReveal(); }}>
          Revelar sem raspar
        </button>
      )}
      <Sparks trigger={burst} />
    </div>
  );
}
