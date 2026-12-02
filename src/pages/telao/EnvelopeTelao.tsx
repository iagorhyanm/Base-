import { Stage } from "../root/common";

export interface EnvelopeView {
  id: string;
  title: string;
  phase: "coleta" | "sorteio" | "revelacao";
  status: string;
  letters: { id: string; at: number }[];
  drawnAt: number | null;
  revealAt: number | null;
}

/** Envelope de oração no telão (versão simples; a animada vem na etapa 3). */
export function EnvelopeTelao({ env }: { env: EnvelopeView | null }) {
  return (
    <Stage label="Envelope de oração">
      <div className="proj-center" style={{ gap: 20 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: "var(--lime)", letterSpacing: 1 }}>ENVELOPE DE ORAÇÃO</div>
        <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 120 }}>{env?.letters.length ?? 0}</div>
        <div style={{ fontSize: 26 }}>pedidos</div>
      </div>
    </Stage>
  );
}
