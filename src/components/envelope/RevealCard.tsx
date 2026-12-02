import { useState } from "react";
import { Avatar } from "../Avatar";
import { Modal } from "../Modal";
import { ScratchCard } from "./ScratchCard";
import { attempt, toast } from "../Toast";
import { scratchDraw, sendNote } from "../../data/store";
import { fileUrl } from "../../data/api";
import type { PrayerDraw } from "../../types";
import { initials } from "../../utils";

/** Cartão de papel com o pedido recebido e a raspadinha de "quem escreveu". */
export function RevealCard({ draw, animate = true }: { draw: PrayerDraw; animate?: boolean }) {
  const [win, setWin] = useState(false);
  const [msg, setMsg] = useState(false);
  const revealed = !!draw.scratchedAt && (!!draw.author || draw.anonymous);
  const a = draw.author;

  return (
    <div className={`${animate ? "scard" : "scard-tilt"}${win ? " win" : ""} paper-lines`} style={{ borderRadius: 16, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8, boxShadow: "0 12px 30px rgba(0,0,0,0.35)", color: "#412402" }}>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase", color: "#854F0B" }}>O pedido que você recebeu</div>
      <div style={{ fontSize: 14, lineHeight: 1.4 }}>“{draw.text}”</div>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase", color: "#854F0B", marginTop: 4 }}>Quem escreveu?</div>
      <ScratchCard
        revealed={revealed}
        onReveal={() => {
          setWin(true);
          attempt(() => scratchDraw(draw.id));
        }}
      >
        {a ? (
          <div className="row" style={{ height: "100%", gap: 12, padding: "0 16px" }}>
            <span style={{ border: "3px solid #3B6D11", borderRadius: "50%" }}><Avatar ini={initials(a.nickname)} color={a.avatarColor} image={fileUrl(a.avatarUrl)} size={48} /></span>
            <span style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 22, lineHeight: 1, color: "#173404" }}>{a.nickname}</span>
              {a.pg && <span style={{ fontSize: 12, fontWeight: 600, color: "#3B6D11", marginTop: 4 }}>{a.pg}</span>}
            </span>
          </div>
        ) : draw.anonymous ? (
          <div style={{ height: "100%", display: "flex", alignItems: "center", padding: "0 14px", fontSize: 13, fontWeight: 700, lineHeight: 1.35, color: "#173404" }}>
            Essa pessoa preferiu ficar anônima, mas agradece suas orações.
          </div>
        ) : (
          <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#3B6D11" }}>Descobrindo...</div>
        )}
      </ScratchCard>
      {revealed && a && (
        <div className="row" style={{ gap: 8, marginTop: 2 }}>
          <button type="button" className="pill dark sm" style={{ flex: 1 }} onClick={() => setMsg(true)}>Mandar mensagem</button>
          <button
            type="button"
            className="pill outline-dark sm"
            style={{ flex: 1 }}
            onClick={() => attempt(() => sendNote(a.id, "quer orar junto com você no sábado"), `Avisamos ${a.nickname} que você quer orar junto`)}
          >
            Orar juntos
          </button>
        </div>
      )}
      {msg && a && <MensagemModal to={a} onClose={() => setMsg(false)} />}
    </div>
  );
}

function MensagemModal({ to, onClose }: { to: { id: string; nickname: string }; onClose: () => void }) {
  const [text, setText] = useState("");
  return (
    <Modal title={`Mensagem para ${to.nickname}`} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return toast("Escreva a mensagem primeiro");
          attempt(() => sendNote(to.id, `te mandou: "${text.trim().slice(0, 200)}"`), "Mensagem enviada").then((ok) => ok && onClose());
        }}
      >
        <label htmlFor="msg-oracao" className="label">Sua mensagem</label>
        <textarea id="msg-oracao" rows={3} className="field" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Tô orando por você essa semana..." />
        <button type="submit" className="cta">Enviar</button>
      </form>
    </Modal>
  );
}
