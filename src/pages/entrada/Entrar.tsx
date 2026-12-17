/**
 * Entrar / Criar conta (Fase 6): senha "estilingue".
 *
 * - A senha aparece como pontinhos desenhados (o <input> de verdade fica com o texto transparente).
 * - Senha recusada (fraca no Criar conta, errada no Entrar): a linha de baixo vira um estilingue
 *   e arremessa os pontos para fora da tela.
 * - Senha aceita: os pontos viram um anel, o anel vira check e a bolinha do check abre como
 *   máscara revelando o Feed (a sessão só abre nessa hora; ver loginPrepare em store.ts).
 * Física em requestAnimationFrame, só com transform e opacity. Respeita prefers-reduced-motion.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { loginPrepare, signupPrepare, type SignupData } from "../../data/store";
// @ts-expect-error módulo JS compartilhado
import { forcaSenha } from "../../../shared/senha.js";
import "./entrar.css";

type Mode = 0 | 1; // 0 = Entrar, 1 = Criar conta
type Phase = "idle" | "fail" | "win" | "done";
type Tone = "muted" | "weak" | "bad" | "good";
type Launch = { vx: number; vy: number };

const H = 52;
const MAX_DOTS = 24;
const CREAM = "#F5F0E6", LIME = "#C6F432", CORAL = "#FF7A59";
const TONE_COLOR: Record<Tone, string> = { muted: "#A3B5A8", weak: "#FFD23F", bad: CORAL, good: LIME };
const ease = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const reduced = () => {
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

function strength(pw: string): { ok: boolean; tone: Tone; text: string } {
  const f = forcaSenha(pw) as { nivel: string; msg: string };
  const tone: Tone = f.nivel === "vazio" ? "muted" : f.nivel === "forte" ? "good" : f.nivel === "fraca" ? "weak" : "bad";
  return { ok: f.nivel === "forte", tone, text: f.msg };
}

/** Máscara simples de telefone brasileiro: (94) 99113-1505 */
function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

/** Revela a tela de baixo (o Feed) por um círculo que nasce no check. */
function revealFrom(screen: HTMLElement, cx: number, cy: number, commit: () => Promise<void>, onError: (e: unknown) => void) {
  const clone = screen.cloneNode(true) as HTMLElement;
  clone.setAttribute("aria-hidden", "true");
  clone.classList.add("lg-clone");
  const rect = screen.getBoundingClientRect();
  Object.assign(clone.style, { top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  // A máscara usa coordenadas do próprio clone.
  cx -= rect.left;
  cy -= rect.top;
  document.body.appendChild(clone);
  const edge = document.createElement("div");
  edge.className = "lg-edge";
  document.body.appendChild(edge);
  const setR = (r: number, edgeOp: number) => {
    const g = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${r}px, #000 ${r + 1}px)`;
    clone.style.maskImage = g;
    clone.style.setProperty("-webkit-mask-image", g);
    edge.style.transform = `translate(${rect.left + cx - r}px, ${rect.top + cy - r}px)`;
    edge.style.width = edge.style.height = `${2 * r}px`;
    edge.style.opacity = String(edgeOp);
  };
  setR(0, 0);
  const t0 = performance.now();
  commit()
    .then(() => {
      // Espera a tela de baixo carregar (no mínimo 150 ms depois do check).
      const wait = Math.max(0, 150 - (performance.now() - t0));
      setTimeout(() => {
        const root = document.getElementById("root");
        root?.animate([{ transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 700, easing: "cubic-bezier(.65,0,.35,1)" });
        const start = performance.now();
        const step = (now: number) => {
          const p = Math.min(1, (now - start) / 700);
          const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          setR(50 + e * Math.max(950, Math.hypot(innerWidth, innerHeight)), Math.max(0, 1 - p * 1.6));
          if (p < 1) requestAnimationFrame(step);
          else {
            clone.remove();
            edge.remove();
          }
        };
        requestAnimationFrame(step);
      }, wait);
    })
    .catch((e) => {
      clone.remove();
      edge.remove();
      onError(e);
    });
}

export default function Entrar() {
  const [mode, setMode] = useState<Mode>(0);
  const [f, setF] = useState<SignupData>({ name: "", email: "", password: "", phone: "", city: "", bairro: "", religion: "" as SignupData["religion"] });
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [t, setT] = useState(0);
  const [msg, setMsg] = useState<{ text: string; tone: Tone } | null>(null);
  const [keep, setKeep] = useState("");
  const [launch, setLaunch] = useState<Launch[]>([]);
  const [waiting, setWaiting] = useState(false); // esperando o servidor
  const [W, setW] = useState(310);
  const raf = useRef<number | null>(null);
  const screenRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const commitRef = useRef<(() => Promise<void>) | null>(null);
  const create = mode === 1;
  const pw = f.password;
  const set = (k: keyof SignupData) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);

  const run = (p: Phase, total: number, after?: () => void, at?: [number, () => void][]) => {
    if (raf.current) cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const marks = [...(at ?? [])];
    setPhase(p);
    setT(0);
    const tick = (now: number) => {
      const el = now - t0;
      while (marks.length && el >= marks[0][0]) marks.shift()![1]();
      if (el >= total) {
        raf.current = null;
        setT(total);
        after?.();
        return;
      }
      setT(el);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  const fail = (text: string) => {
    const n = Math.min(pw.length, MAX_DOTS);
    if (reduced() || !n) {
      setF((x) => ({ ...x, password: "" }));
      setMsg({ text, tone: "bad" });
      inputRef.current?.focus();
      return;
    }
    setKeep(pw);
    setLaunch(Array.from({ length: n }, (_, i) => ({ vx: (i - (n - 1) / 2) * 0.05 + Math.sin(i * 12.9898) * 0.09, vy: -(0.95 + ((i * 7) % 5) * 0.11) })));
    setMsg(null);
    run(
      "fail",
      1700,
      () => {
        setPhase("idle");
        setKeep("");
        inputRef.current?.focus();
      },
      [[470, () => {
        setF((x) => ({ ...x, password: "" }));
        setMsg({ text, tone: "bad" });
      }]],
    );
  };

  const win = (commit: () => Promise<void>) => {
    commitRef.current = commit;
    if (reduced()) {
      commit().catch((e) => setMsg({ text: (e as Error).message, tone: "bad" }));
      return;
    }
    setKeep(pw);
    setMsg(null);
    run("win", 1850, () => {
      setPhase("done");
      const box = boxRef.current!.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top - 58;
      revealFrom(screenRef.current!, cx, cy, commit, (e) => {
        setPhase("idle");
        setKeep("");
        setMsg({ text: (e as Error).message || "Sem conexão. Tenta de novo.", tone: "bad" });
      });
    });
  };

  const submit = async () => {
    if (phase !== "idle" || waiting) return;
    if (!pw) return setMsg({ text: create ? "Escreve uma senha primeiro." : "Faltou a senha.", tone: "bad" });
    if (create) {
      const st = strength(pw);
      if (!st.ok) return fail("Jogada fora: comum demais. Tenta 3 ou 4 palavras.");
      if (!f.religion) return setMsg({ text: "Diz se você é adventista ou visita.", tone: "bad" });
    }
    setWaiting(true);
    setMsg(null);
    try {
      const commit = create ? await signupPrepare(f) : await loginPrepare(f.email, pw);
      setWaiting(false);
      win(commit);
    } catch (e) {
      setWaiting(false);
      const err = e as Error & { status?: number };
      if (err.status === 0 || err.status === undefined || err.status >= 500) return setMsg({ text: "Sem conexão. Tenta de novo.", tone: "bad" });
      if (!create && err.status === 401) return fail("Não é essa senha. Tenta de novo.");
      if (create && /senha/i.test(err.message)) return fail("Jogada fora: comum demais. Tenta 3 ou 4 palavras.");
      setMsg({ text: err.message, tone: "bad" });
    }
  };

  const swap = (m: Mode) => {
    if (phase !== "idle" || waiting) return;
    setMode(m);
    setMsg(null);
    setF((x) => ({ ...x, password: "" }));
  };

  // ---------------------------------------------------------------- desenho (port do design)
  const CX = W / 2;
  const live = phase === "fail" || phase === "win" ? keep : pw;
  const n = Math.min(live.length, MAX_DOTS);
  const restX = (i: number) => 18 + i * Math.min(11, (W - 60) / MAX_DOTS);
  let depth = 0;
  let slingVisible = false;
  if (phase === "fail") {
    slingVisible = t < 1100;
    if (t < 380) depth = 58 * ease(t / 380);
    else {
      const tau = t - 380;
      depth = 58 * Math.cos((tau / 260) * 2 * Math.PI) * Math.exp(-tau / 180);
    }
  } else if (phase === "win") {
    slingVisible = t < 900;
    depth = t < 420 ? 40 * ease(t / 420) : 40 * (1 - ease((t - 420) / 420));
  }
  const curveY = (x: number) => {
    const u = x / W;
    return H + 4 * depth * u * (1 - u);
  };
  const slingPath = `M0 ${H} Q${CX} ${H + 2 * depth} ${W} ${H}`;
  const showPlain = show && phase === "idle";
  const dots: { x: number; y: number; o: number; c: string; size: number; glow: string; fresh: boolean }[] = [];
  if (!showPlain) {
    for (let i = 0; i < n; i++) {
      let x = restX(i), y = H / 2, o = 1, c = CREAM, size = 8, glow = "none";
      if (phase === "fail") {
        const tx = CX + (restX(i) - CX) * 0.5;
        if (t < 430) {
          const e = ease(t / 380);
          x = restX(i) + (tx - restX(i)) * e;
          y = H / 2 + (curveY(x) - 6 - H / 2) * e;
          c = t > 200 ? CORAL : CREAM;
        } else {
          const tau = t - 430;
          const L = launch[i] ?? { vx: 0, vy: -1 };
          const y0 = curveY(tx) - 6;
          x = tx + L.vx * tau * 2.2;
          y = y0 + L.vy * tau + 0.5 * 0.0019 * tau * tau;
          o = Math.max(0, 1 - Math.max(0, tau - 650) / 450);
          glow = "0 0 10px rgba(245,240,230,.6)";
          size = 9;
        }
      } else if (phase === "win" || phase === "done") {
        const tx = CX + (restX(i) - CX) * 0.6;
        const ang = -Math.PI / 2 + (i / Math.max(1, n)) * 2 * Math.PI;
        c = LIME;
        glow = "0 0 8px rgba(198,244,50,.7)";
        if (phase === "done") o = 0;
        else if (t < 420) {
          const e = ease(t / 420);
          x = restX(i) + (tx - restX(i)) * e;
          y = H / 2 + (curveY(x) - 6 - H / 2) * e;
        } else if (t < 1150) {
          const e = ease((t - 420 - i * 12) / 600);
          const sx = tx, sy = curveY(tx) - 6;
          const a = ang + (1 - e) * -1.2;
          const ex = CX + Math.cos(a) * 50, ey = -58 + Math.sin(a) * 50;
          x = sx + (ex - sx) * e;
          y = sy + (ey - sy) * e - Math.sin(e * Math.PI) * 30;
        } else {
          x = CX + Math.cos(ang) * 50;
          y = -58 + Math.sin(ang) * 50;
          o = Math.max(0, 1 - (t - 1150) / 350);
        }
      }
      dots.push({ x, y, o, c, size, glow, fresh: phase === "idle" && i === n - 1 });
    }
  }
  const ringP = phase === "done" ? 1 : phase === "win" ? Math.max(0, Math.min(1, (t - 1000) / 500)) : 0;
  const checkP = phase === "done" ? 1 : phase === "win" ? Math.max(0, Math.min(1, (t - 1450) / 380)) : 0;
  const formOp = phase === "done" ? 0 : phase === "win" ? Math.max(0, 1 - Math.max(0, t - 700) / 450) : 1;
  const st = strength(pw);
  const tone: Tone = msg ? msg.tone : create ? st.tone : "muted";
  const msgText = msg?.text ?? (create ? st.text : "Esqueceu? Toque em \"Esqueci a senha\" embaixo.");
  const winning = phase === "win" || phase === "done";
  const boxBorder = (phase === "fail" && t < 1100) || (winning && t < 900) ? "transparent" : winning ? LIME : tone === "bad" ? CORAL : create && st.ok ? LIME : "var(--border)";
  const busy = phase !== "idle" || waiting;
  const btnLabel = waiting || (phase === "win" && t < 1000) ? (create ? "Criando conta" : "Entrando") : winning ? (create ? "Conta criada" : "Pronto") : create ? "Criar conta" : "Entrar";

  return (
    <main ref={screenRef} className="lg">
      <div className="lg-top">
        <div className="lg-logo">BASE<span>.</span></div>
        <span className="lg-chip">Comunidade 21</span>
      </div>
      <div style={{ opacity: formOp, transition: "none" }} className="lg-head">
        <h1>
          {create ? "CRIA TUA" : "BORA PRA"}
          <br />
          <span>{create ? "CONTA." : "BASE."}</span>
        </h1>
        <p>{create ? "Uma senha que ninguém adivinha: frase longa ganha de símbolo." : "Entra pra ver a lição da semana, a classe de sábado e o teu PG."}</p>
        <div className="lg-tabs" role="tablist" aria-label="Entrar ou criar conta">
          {(["Entrar", "Criar conta"] as const).map((l, i) => (
            <button key={l} type="button" role="tab" aria-selected={mode === i} className={mode === i ? "on" : ""} onClick={() => swap(i as Mode)}>{l}</button>
          ))}
        </div>
      </div>

      <form
        className="lg-card"
        style={{ background: formOp < 0.99 ? "transparent" : undefined, borderColor: formOp < 0.99 ? "transparent" : undefined }}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="lg-fields" style={{ opacity: formOp }}>
          {create && (
            <label className="lg-l">
              Nome
              <input className="lg-in" value={f.name} onChange={(e) => set("name")(e.target.value)} autoComplete="name" required maxLength={60} disabled={busy} />
            </label>
          )}
          <label className="lg-l">
            Email
            <input className="lg-in" type="email" value={f.email} onChange={(e) => set("email")(e.target.value)} autoComplete="email" required autoCapitalize="none" placeholder="voce@email.com" disabled={busy} />
          </label>
          {create && (
            <>
              <label className="lg-l">
                Telefone (WhatsApp)
                <input className="lg-in" type="tel" inputMode="tel" value={f.phone} onChange={(e) => set("phone")(maskPhone(e.target.value))} placeholder="(94) 99999-9999" autoComplete="tel" required disabled={busy} />
              </label>
              <div className="lg-two">
                <label className="lg-l">
                  Cidade
                  <input className="lg-in" value={f.city} onChange={(e) => set("city")(e.target.value)} autoComplete="address-level2" required maxLength={60} disabled={busy} />
                </label>
                <label className="lg-l">
                  Bairro
                  <input className="lg-in" value={f.bairro} onChange={(e) => set("bairro")(e.target.value)} required maxLength={60} disabled={busy} />
                </label>
              </div>
              <fieldset className="lg-rel">
                <legend className="lg-l">Você é adventista?</legend>
                {([["adventista", "Sou adventista"], ["visita", "Não sou (visita)"]] as const).map(([v, l]) => (
                  <label key={v} className={f.religion === v ? "on" : ""}>
                    <input type="radio" name="religiao" value={v} checked={f.religion === v} onChange={() => setF((x) => ({ ...x, religion: v }))} disabled={busy} />
                    {l}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          <span className="lg-l" id="lg-pw-l">Senha</span>
        </div>

        <div className="lg-pw" ref={boxRef}>
          <div className="lg-box" style={{ borderColor: formOp < 0.99 ? "transparent" : boxBorder, background: formOp < 0.99 ? "transparent" : undefined }}>
            <input
              ref={inputRef}
              className="lg-pin"
              type={show ? "text" : "password"}
              value={pw}
              onChange={(e) => {
                set("password")(e.target.value);
                setMsg(null);
              }}
              aria-labelledby="lg-pw-l"
              aria-invalid={tone === "bad"}
              aria-describedby="lg-msg"
              autoComplete={create ? "new-password" : "current-password"}
              placeholder={create ? "Ex.: cafe com a galera no sabado" : "Tua senha"}
              style={{ color: showPlain ? CREAM : "transparent", opacity: formOp }}
              readOnly={busy}
            />
            <button type="button" className="lg-eye" aria-label={show ? "Esconder senha" : "Mostrar senha"} aria-pressed={show} onClick={() => setShow(!show)} style={{ opacity: formOp }}>
              {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </button>
          </div>
          <svg className="lg-sling" width={W} height={H + 130} viewBox={`0 0 ${W} ${H + 130}`} aria-hidden="true" style={{ opacity: slingVisible ? 1 : 0 }}>
            <path d={slingPath} fill="none" stroke={phase === "win" ? LIME : CORAL} strokeWidth="3" strokeLinecap="round" />
          </svg>
          <div className="lg-dots" aria-hidden="true">
            {dots.map((d, i) => (
              <i
                key={i}
                className={d.fresh ? "lg-dot pop" : "lg-dot"}
                style={{ transform: `translate(${d.x - d.size / 2}px, ${d.y - d.size / 2}px)`, opacity: d.o, background: d.c, width: d.size, height: d.size, boxShadow: d.glow }}
              />
            ))}
            {(ringP > 0 || phase === "done") && (
              <svg className="lg-ring" width="120" height="120" viewBox="0 0 120 120" style={{ transform: `translate(${CX - 60}px, -118px)` }}>
                <circle cx="60" cy="60" r="50" fill="none" stroke={LIME} strokeWidth="4" strokeDasharray="315" strokeDashoffset={315 * (1 - ringP)} transform="rotate(-90 60 60)" strokeLinecap="round" />
                <path d="M40 61 L54 75 L81 46" fill="none" stroke={CREAM} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="70" strokeDashoffset={70 * (1 - checkP)} />
              </svg>
            )}
          </div>
        </div>

        <p id="lg-msg" className="lg-msg" role="status" aria-live="polite" style={{ color: TONE_COLOR[tone], opacity: formOp }}>{msgText}</p>
        <button type="submit" className="lg-btn pr" disabled={busy} style={{ opacity: formOp }}>
          {(waiting || (phase === "win" && t < 1000)) && <span className="lg-spin" aria-hidden="true" />}
          {btnLabel}
        </button>
        <p className="lg-foot" style={{ opacity: formOp }}>
          {create ? (
            <>
              Já faz parte? <button type="button" onClick={() => swap(0)}>Entrar</button>
            </>
          ) : (
            <>
              <button type="button" className="soft" onClick={() => setMsg({ text: "Fala com a Diretoria da Base: ela gera uma senha nova pra você.", tone: "muted" })}>Esqueci a senha</button> ·{" "}
              <button type="button" onClick={() => swap(1)}>Criar conta</button>
            </>
          )}
        </p>
      </form>
    </main>
  );
}
