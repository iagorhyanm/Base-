import { useEffect, useState } from "react";

const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const COLORS = ["var(--lime)", "var(--text)", "var(--lime)", "var(--sand)"];

/** Explosão de faíscas. Muda `trigger` para disparar de novo. */
export function Sparks({ trigger }: { trigger: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!trigger) return;
    setOn(false);
    const a = setTimeout(() => setOn(true), 20);
    const b = setTimeout(() => setOn(false), 1100);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [trigger]);
  return (
    <div className={`sparks${on ? " on" : ""}`} aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 10 }}>
      {ANGLES.map((a, i) => <span key={a} style={{ ["--a" as string]: `${a}deg`, background: COLORS[i % 4] }} />)}
    </div>
  );
}
