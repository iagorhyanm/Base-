import { useState } from "react";
import { ArrowUp } from "lucide-react";
import type { LiveMoment } from "../../types";
import { sendLetter, serverNow } from "../../data/store";
import { Envelope } from "./Envelope";
import { RevealCard } from "./RevealCard";
import { Switch } from "../Switch";

/** O Envelope de oração dentro do card "AO VIVO" (lado do jovem). */
export function PrayerMoment({ moment }: { moment: LiveMoment }) {
  const p = moment.prayer;
  const [reveal, setReveal] = useState(true);
  const [justSent, setJustSent] = useState(false);
  // Enquanto o envelope sobe para o telão, ele continua na tela mesmo que o pedido já tenha chegado.
  const [flying, setFlying] = useState(false);
  const [opened, setOpened] = useState(false);
  const hint = (t: string) => <div style={{ fontSize: 13, fontWeight: 600, color: "var(--mid)" }}>{t}</div>;
  const sentBox = (
    <div className="stage3d" style={{ alignItems: "center", padding: 20 }}>
      <div className="stack" style={{ alignItems: "center", gap: 10, color: "var(--text)", textAlign: "center" }} role="status">
        <ArrowUp size={40} strokeWidth={2.5} color="var(--lime)" aria-hidden="true" className="sent-up" />
        <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 20 }}>SEU PEDIDO FOI PRO TELÃO</span>
        <span style={{ fontSize: 13, color: "var(--text-3)" }}>Olha lá na frente! Quando o sorteio acontecer, um envelope volta pra você.</span>
      </div>
    </div>
  );

  if (moment.phase === "coleta") {
    if (p?.sent && !justSent && !flying) return <>{hint("Seu pedido foi pro telão")}{sentBox}</>;
    if (justSent) return sentBox;
    return (
      <>
        {hint(opened ? "Escreva no papel e feche o envelope" : "Toque no envelope para abrir")}
        <div onClick={() => setOpened(true)}>
          <Envelope mode="write" onSend={async (t) => {
            await sendLetter(moment.id, t, reveal);
            setFlying(true);
          }} onSent={() => setJustSent(true)} />
        </div>
        <div className="on-paper" style={{ borderRadius: 14, border: "1.5px solid var(--paper-line)", padding: "0 12px" }}>
          <Switch checked={reveal} onChange={setReveal} inline trackFirst>Revelar meu nome no próximo sábado</Switch>
        </div>
      </>
    );
  }

  const draw = p?.draw;
  // Sorteio acontecendo no telão: o envelope chega no fim da animação.
  if (!draw && p?.sent && p.revealAt && serverNow() < p.revealAt + 5000) {
    return (
      <div className="stage3d" style={{ alignItems: "center", height: 160, padding: 20 }} role="status">
        <p style={{ margin: 0, color: "var(--text)", textAlign: "center", fontWeight: 800, fontSize: 18 }}>
          Sorteio no telão. Olha lá na frente!
        </p>
      </div>
    );
  }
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
