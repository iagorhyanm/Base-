import { ChevronLeft } from "lucide-react";

/** Botão "voltar" para as telas de entrada (sem histórico de rotas). */
export function BackButtonPlain({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="icon-btn" aria-label="Voltar" onClick={onClick}>
      <ChevronLeft size={22} aria-hidden="true" />
    </button>
  );
}
