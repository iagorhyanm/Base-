import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { setVerseMemorized } from "../data/store";
import { attempt } from "./Toast";

const norm = (s: string) =>
  s.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/** Esconde algumas palavras do verso para o jovem preencher. */
export function VerseTrainer({ verse, reference, onClose }: { verse: string; reference: string; onClose: () => void }) {
  const words = useMemo(() => verse.split(/\s+/).filter(Boolean), [verse]);
  const hidden = useMemo(() => {
    const idx = words.map((w, i) => ({ w, i })).filter(({ w }) => norm(w).length >= 3).map(({ i }) => i);
    const pick = idx.filter((_, k) => k % 3 === 1);
    return new Set(pick.length ? pick : idx.slice(0, 1));
  }, [words]);
  const [values, setValues] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState(false);

  const allRight = [...hidden].every((i) => norm(values[i] ?? "") === norm(words[i]));

  return (
    <Modal title="Treinar o verso" onClose={onClose}>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Complete as palavras que faltam.</p>
      <div className="card paper" style={{ lineHeight: 2.2, fontSize: 16, fontWeight: 600 }}>
        {words.map((w, i) =>
          hidden.has(i) ? (
            <label key={i} style={{ display: "inline" }}>
              <span className="sr-only">Palavra {i + 1}</span>
              <input
                value={values[i] ?? ""}
                onChange={(e) => {
                  setValues({ ...values, [i]: e.target.value });
                  setChecked(false);
                }}
                aria-invalid={checked && norm(values[i] ?? "") !== norm(w)}
                style={{
                  width: `${Math.max(4, w.length + 1)}ch`, margin: "0 4px", padding: "2px 6px", borderRadius: 8,
                  border: `2px solid ${checked ? (norm(values[i] ?? "") === norm(w) ? "var(--mid)" : "var(--live)") : "var(--paper-line)"}`,
                  background: "var(--paper)", color: "var(--on-lime)", fontWeight: 700,
                }}
              />
            </label>
          ) : (
            <span key={i}>{w} </span>
          ),
        )}
        <div style={{ fontSize: 13, color: "var(--mid)", marginTop: 4 }}>{reference}</div>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        {checked && (
          <span className="grow" style={{ fontWeight: 700, color: allRight ? "var(--lime)" : "var(--sand)" }} role="status">
            {allRight ? "Verso memorizado!" : "Quase! Confira as palavras em vermelho."}
          </span>
        )}
        <button
          type="button"
          className="pill lime"
          style={{ marginLeft: "auto" }}
          onClick={() => {
            setChecked(true);
            if (allRight) attempt(setVerseMemorized, "Conquista: Verso memorizado");
          }}
        >
          Conferir
        </button>
      </div>
    </Modal>
  );
}
