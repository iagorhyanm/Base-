import { useState } from "react";
import { Modal } from "./Modal";
import { setCoordinator } from "../data/store";
import { toast } from "./Toast";

/** Pede o PIN do coordenador. Não é segurança de verdade: só evita clique acidental. */
export function PinDialog({ onClose, onOk }: { onClose: () => void; onOk?: () => void }) {
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <Modal title="Modo coordenador" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (setCoordinator(true, pin.trim())) {
            toast("Modo coordenador ligado nesta aba");
            onOk?.();
            onClose();
          } else setWrong(true);
        }}
      >
        <div>
          <label htmlFor="pin" className="label">PIN do coordenador</label>
          <input
            id="pin"
            className="field"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setWrong(false);
            }}
            aria-invalid={wrong}
            aria-describedby={wrong ? "pin-erro" : undefined}
          />
          {wrong && <p id="pin-erro" role="alert" style={{ color: "var(--sand)", margin: "8px 0 0", fontSize: 14 }}>PIN errado.</p>}
        </div>
        <button type="submit" className="cta" disabled={!pin.trim()}>Entrar como coordenador</button>
      </form>
    </Modal>
  );
}
