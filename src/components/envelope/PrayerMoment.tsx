import { useState } from "react";
import { Check } from "lucide-react";
import type { LiveMoment } from "../../types";
import { sendLetter } from "../../data/store";
import { Envelope } from "./Envelope";
import { RevealCard } from "./RevealCard";
import { Switch } from "../Switch";

/** O Envelope de oração dentro do card "AO VIVO" (lado do jovem). */
export function PrayerMoment({ moment }: { moment: LiveMoment }) {
  const p = moment.prayer;
  const [reveal, setReveal] = useState(true);
  const [justSent, setJustSent] = useState(false);
  const [opened, setOpened] = useState(false);
  const hint = (t: string) => <div style={{ fontSize: 13, fontWeight: 600, color: "var(--mid)" }}>{t}</div>;
  const sentBox = (
    <div className="stage3d" style={{ alignItems: "center", padding: 20 }}>
      <div className="stack" style={{ alignItems: "center", gap: 10, color: "var(--text)", textAlign: "center" }} role="status">
        <span style={{ width: 56, height: 56, borderRadius: 28, background: "var(--lime)", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Check size={26} strokeWidth={2.5} aria-hidden="true" />
        </span>
        <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 20 }}>PEDIDO ENVIADO</span>
        <span style={{ fontSize: 13, color: "var(--text-3)" }}>Aguarde o sorteio. Você vai receber o pedido de alguém pra orar.</span>
      </div>
    </div>
  );

  if (moment.phase === "coleta") {
    if (p?.sent && !justSent) return <>{hint("Seu pedido está guardado")}{sentBox}</>;
    if (justSent) return sentBox;
    return (
      <>
        {hint(opened ? "Escreva no papel e feche o envelope" : "Toque no envelope para abrir")}
        <div onClick={() => setOpened(true)}>
          <Envelope mode="write" onSend={(t) => sendLetter(moment.id, t, reveal)} onSent={() => setJustSent(true)} />
        </div>
        <div className="on-paper" style={{ borderRadius: 14, border: "1.5px solid var(--paper-line)", padding: "0 12px" }}>
          <Switch checked={reveal} onChange={setReveal} inline trackFirst>Revelar meu nome no próximo sábado</Switch>
        </div>
      </>
    );
  }

  const draw = p?.draw;
  if (!draw) {
    return (
      <div className="stage3d" style={{ alignItems: "center", height: 160, padding: 20 }}>
        <p style={{ margin: 0, color: "var(--text)", textAlign: "center", fontWeight: 700 }}>
          {p?.sent ? "Seu pedido não entrou no sorteio desta rodada." : "Você não enviou pedido nesta rodada."}
        </p>
      </div>
    );
  }

  if (moment.phase === "sorteio") {
    return (
      <>
        {hint(opened ? "Ore por essa pessoa durante a semana" : "Chegou um pedido pra você. Toque para abrir")}
        <Envelope mode="read" text={draw.text} onOpen={() => setOpened(true)} />
        {opened && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--mid)" }}>Quem escreveu? Você descobre no próximo sábado.</div>}
      </>
    );
  }

  return (
    <>
      {hint(draw.scratchedAt ? "Revelado! Que tal mandar uma mensagem?" : "Raspe a área dourada pra descobrir quem escreveu")}
      <div className="stage3d" style={{ alignItems: "center", height: "auto", padding: 14, display: "block" }}>
        <RevealCard draw={draw} />
      </div>
    </>
  );
}
