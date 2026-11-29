import { ChevronLeft, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Props {
  label?: string;
  fallback?: string;
  close?: boolean;
  dark?: boolean;
}

/** Volta para a tela anterior; se o app foi aberto direto nesta tela, vai para `fallback`. */
export function BackButton({ label = "Voltar", fallback = "/", close, dark }: Props) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className={`icon-btn${dark ? " dark" : ""}`}
      aria-label={label}
      onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback))}
    >
      {close ? <X size={20} aria-hidden="true" /> : <ChevronLeft size={22} aria-hidden="true" />}
    </button>
  );
}
