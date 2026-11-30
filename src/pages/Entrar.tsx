import { useEffect, useState } from "react";
import { createAccount, listPGs } from "../data/store";
import { toast } from "../components/Toast";

/** Primeira vez no aparelho: só o nome e o PG. Sem senha. */
export default function Entrar() {
  const [name, setName] = useState("");
  const [pgs, setPgs] = useState<string[]>([]);
  const [pg, setPg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listPGs()
      .then((list) => {
        setPgs(list);
        setPg((cur) => cur || list[0] || "");
      })
      .catch(() => undefined);
  }, []);

  return (
    <main className="px" style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, paddingTop: 40, paddingBottom: 40 }}>
      <div>
        <div className="row" style={{ gap: 8, alignItems: "baseline" }}>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 56, letterSpacing: -2, lineHeight: 1 }}>BASE</span>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 700, fontSize: 20, color: "var(--lime)" }}>21</span>
        </div>
        <p style={{ margin: "12px 0 0", fontSize: 17, color: "var(--text-3)", lineHeight: 1.45 }}>
          A classe de jovens da Escola Sabatina da Comunidade 21.
        </p>
      </div>

      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || busy) return;
          setBusy(true);
          createAccount(name, pg).catch(() => {
            toast("Não deu para entrar. Confira a internet e tente de novo.");
            setBusy(false);
          });
        }}
      >
        <div>
          <label htmlFor="nome" className="label">Seu apelido na Base</label>
          <input
            id="nome"
            className="field"
            placeholder="Como a galera te chama"
            autoComplete="nickname"
            maxLength={30}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>
        <div>
          <label htmlFor="pg" className="label">Seu PG</label>
          <select id="pg" className="field" value={pg} onChange={(e) => setPg(e.target.value)}>
            {pgs.map((p) => <option key={p}>{p}</option>)}
            <option value="">Ainda não tenho PG</option>
          </select>
        </div>
        <button type="submit" className="cta" disabled={!name.trim() || busy} style={{ opacity: name.trim() && !busy ? 1 : 0.55 }}>
          {busy ? "Entrando..." : "Entrar na Base"}
        </button>
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          Sem senha: seu acesso fica guardado neste aparelho. Dá para trocar o apelido depois, no Perfil.
        </p>
      </form>
    </main>
  );
}
