import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { rootCall, useAppState } from "../../data/store";
import { BackButton } from "../../components/BackButton";
import { RootLogo } from "./common";

/** Entrar no Base Root pelo código de 4 dígitos (quem não viu o convite). */
export default function RootEntrar() {
  const s = useAppState();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [name, setName] = useState(s.user.name);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main className="px stack" style={{ minHeight: "var(--tela)", paddingTop: 20 }}>
      <header className="row"><BackButton /><RootLogo size={22} /></header>
      <form
        className="stack"
        style={{ marginTop: 24 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            const { id } = await rootCall<{ id: string }>("rootGameByCode", { code });
            await rootCall("rootJoin", { gameId: id, nickname: name });
            sessionStorage.setItem("base21:root-jogando", id);
            navigate(`/root/jogar/${id}`);
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : "Não deu para entrar.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 className="title-l">Entrar no jogo</h1>
        <div>
          <label htmlFor="codigo" className="label">Código do telão</label>
          <input id="codigo" className="field" inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} style={{ fontSize: 32, letterSpacing: 10, textAlign: "center", fontWeight: 800 }} autoFocus />
        </div>
        <div>
          <label htmlFor="apelido" className="label">Seu nome no jogo</label>
          <input id="apelido" className="field" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {err && <p role="alert" style={{ color: "var(--sand)", margin: 0 }}>{err}</p>}
        <button type="submit" className="cta" disabled={code.length !== 4 || busy}>{busy ? "Entrando..." : "Quero jogar"}</button>
      </form>
    </main>
  );
}
