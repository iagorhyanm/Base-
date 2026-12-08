import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { login, signup, type SignupData } from "../../data/store";
import { BackButtonPlain } from "./BackButtonPlain";

type Mode = "inicio" | "cadastro" | "login";

/** Página inicial: criar conta ou entrar. */
export default function Entrar() {
  const [mode, setMode] = useState<Mode>("inicio");
  if (mode === "cadastro") return <Cadastro onBack={() => setMode("inicio")} onLogin={() => setMode("login")} />;
  if (mode === "login") return <Login onBack={() => setMode("inicio")} onSignup={() => setMode("cadastro")} />;
  return (
    <main className="px entrada-inicio" style={{ minHeight: "var(--tela)", display: "flex", flexDirection: "column", gap: 22, paddingTop: 20, paddingBottom: 28 }}>
      <div className="entrada-marca" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontWeight: 900, fontSize: 22, letterSpacing: -0.8 }}>BASE<span style={{ color: "var(--lime)" }}>.</span></div>
        <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gridTemplateRows: "repeat(2, minmax(96px, 1fr))", gap: 8, flex: 1, maxHeight: 320, minHeight: 210 }}>
          <div className="blk surface" style={{ gridRow: "span 2", borderRadius: 24, padding: 12, justifyContent: "flex-end" }}>
            <span style={{ fontWeight: 900, fontSize: 13, color: "var(--lime)", letterSpacing: 1 }}>SÁB 9H</span>
            <span style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.05 }}>Escola Sabatina</span>
          </div>
          <div className="blk lime" style={{ borderRadius: 24, alignItems: "center", justifyContent: "center", padding: 0 }}>
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#07110B" strokeWidth="2.4"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" fill="#07110B" /></svg>
          </div>
          <div className="blk violet" style={{ borderRadius: 24, padding: 12, justifyContent: "flex-end" }}>
            <span style={{ fontWeight: 900, fontSize: 22, letterSpacing: -0.5 }}>PG</span>
          </div>
          <div className="blk coral" style={{ gridColumn: "span 2", borderRadius: 24, alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontWeight: 900, fontSize: 30, letterSpacing: -1 }}>JUNTOS.</span>
          </div>
        </div>
        <h1 style={{ margin: 0, fontWeight: 900, fontSize: 36, lineHeight: 0.95, letterSpacing: -1.4 }}>
          A BASE AGORA CABE NO SEU <span style={{ color: "var(--lime)" }}>BOLSO.</span>
        </h1>
        <p style={{ margin: 0, fontSize: 16, color: "var(--text-soft)", lineHeight: 1.45 }}>
          A lição da Escola Sabatina, a classe de sábado, os PGs e a galera da Base, num lugar só.
        </p>
      </div>
      <div className="stack entrada-acoes" style={{ gap: 10 }}>
        <button type="button" className="cta" onClick={() => setMode("cadastro")}>Criar minha conta</button>
        <button type="button" className="pill outline" style={{ minHeight: 52 }} onClick={() => setMode("login")}>Já faço parte · Entrar</button>
      </div>
    </main>
  );
}

function SenhaField({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <input id={id} className="field" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} minLength={6} required style={{ paddingRight: 52 }} />
      <button type="button" className="act" aria-label={show ? "Esconder senha" : "Mostrar senha"} onClick={() => setShow(!show)} style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", border: 0, padding: 0, width: 44 }}>
        {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Máscara simples de telefone brasileiro: (94) 99113-1505 */
function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function Cadastro({ onBack, onLogin }: { onBack: () => void; onLogin: () => void }) {
  const [f, setF] = useState<SignupData>({ name: "", email: "", password: "", phone: "", city: "", bairro: "", religion: "" as SignupData["religion"] });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof SignupData) => (v: string) => setF({ ...f, [k]: v });

  return (
    <main className="px" style={{ minHeight: "var(--tela)", paddingTop: 20, paddingBottom: 36 }}>
      <BackButtonPlain onClick={onBack} />
      <h1 className="title-l" style={{ margin: "16px 0 4px", fontSize: 30 }}>Criar conta</h1>
      <p className="muted" style={{ margin: "0 0 20px" }}>Leva um minutinho.</p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!f.religion) return setErr("Diga se você é adventista ou visita.");
          setErr("");
          setBusy(true);
          try {
            await signup(f);
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : "Não deu para criar a conta.");
            setBusy(false);
          }
        }}
      >
        <div>
          <label htmlFor="c-nome" className="label">Nome</label>
          <input id="c-nome" className="field" value={f.name} onChange={(e) => set("name")(e.target.value)} autoComplete="name" required maxLength={60} />
        </div>
        <div>
          <label htmlFor="c-email" className="label">E-mail</label>
          <input id="c-email" className="field" type="email" value={f.email} onChange={(e) => set("email")(e.target.value)} autoComplete="email" required autoCapitalize="none" />
        </div>
        <div>
          <label htmlFor="c-senha" className="label">Senha (mínimo 6 caracteres)</label>
          <SenhaField id="c-senha" value={f.password} onChange={set("password")} autoComplete="new-password" />
        </div>
        <div>
          <label htmlFor="c-tel" className="label">Telefone (WhatsApp)</label>
          <input id="c-tel" className="field" type="tel" inputMode="tel" value={f.phone} onChange={(e) => set("phone")(maskPhone(e.target.value))} placeholder="(94) 99999-9999" autoComplete="tel" required />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label htmlFor="c-cidade" className="label">Cidade</label>
            <input id="c-cidade" className="field" value={f.city} onChange={(e) => set("city")(e.target.value)} autoComplete="address-level2" required maxLength={60} />
          </div>
          <div>
            <label htmlFor="c-bairro" className="label">Bairro</label>
            <input id="c-bairro" className="field" value={f.bairro} onChange={(e) => set("bairro")(e.target.value)} required maxLength={60} />
          </div>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Você é adventista?</legend>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {([["adventista", "Sou adventista"], ["visita", "Não sou (visita)"]] as const).map(([v, l]) => (
              <label key={v} className="card sm row" style={{ gap: 10, cursor: "pointer", minHeight: 56, border: f.religion === v ? "2px solid var(--lime)" : "2px solid var(--line)" }}>
                <input type="radio" name="religiao" value={v} checked={f.religion === v} onChange={() => setF({ ...f, religion: v })} style={{ width: 20, height: 20, accentColor: "var(--lime)" }} />
                <span style={{ fontWeight: 700, fontSize: 14 }}>{l}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {err && <p role="alert" style={{ color: "var(--sand)", margin: 0, fontWeight: 600 }}>{err}</p>}
        <button type="submit" className="cta" disabled={busy}>{busy ? "Criando..." : "Criar conta"}</button>
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          Já tem conta? <button type="button" onClick={onLogin} style={{ background: "none", border: 0, color: "var(--lime)", fontWeight: 700, padding: 0, minHeight: 32 }}>Entrar</button>
        </p>
      </form>
    </main>
  );
}

function Login({ onBack, onSignup }: { onBack: () => void; onSignup: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="px" style={{ minHeight: "var(--tela)", paddingTop: 20, paddingBottom: 36 }}>
      <BackButtonPlain onClick={onBack} />
      <h1 className="title-l" style={{ margin: "16px 0 20px", fontSize: 30 }}>Entrar</h1>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr("");
          setBusy(true);
          try {
            await login(email, password);
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : "Não deu para entrar.");
            setBusy(false);
          }
        }}
      >
        <div>
          <label htmlFor="l-email" className="label">E-mail</label>
          <input id="l-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoCapitalize="none" />
        </div>
        <div>
          <label htmlFor="l-senha" className="label">Senha</label>
          <SenhaField id="l-senha" value={password} onChange={setPassword} autoComplete="current-password" />
        </div>
        {err && <p role="alert" style={{ color: "var(--sand)", margin: 0, fontWeight: 600 }}>{err}</p>}
        <button type="submit" className="cta" disabled={busy}>{busy ? "Entrando..." : "Entrar"}</button>
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          Esqueceu a senha? Fale com a Diretoria da Base.
        </p>
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          Ainda não tem conta? <button type="button" onClick={onSignup} style={{ background: "none", border: 0, color: "var(--lime)", fontWeight: 700, padding: 0, minHeight: 32 }}>Criar conta</button>
        </p>
      </form>
    </main>
  );
}
