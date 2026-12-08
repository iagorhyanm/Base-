import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import QrScanner from "qr-scanner";
import { ChevronLeft, ChevronRight, Plus, Power, QrCode, X } from "lucide-react";
import { BackButton } from "../../components/BackButton";
import { callServer, onTopics } from "../../data/store";
import { fileUrl } from "../../data/api";
import { toast } from "../../components/Toast";
import { useWakeLock } from "./useWakeLock";
import { SOURCE_LABEL, type PollView, type PresentationView, type ScreenMode } from "./Projecao";

/**
 * CONTROLE REMOTO (celular do professor). Pareia com o telão pelo código
 * de 4 dígitos ou pelo QR e comanda tudo o que aparece na projeção.
 */

interface QuizItem { id: string; title: string; questions: number; by: string; created: number }
interface GameItem { id: string; title: string; code: string; status: string; index: number; total: number; players: number }
interface PresItem extends Omit<PresentationView, "slides"> { count: number; thumb: string | null }
interface EnvItem { id: string; title: string; phase: string; status: string; created: number }
interface CodeItem { id: string; name: string; points: number; status: string; count: number }
interface Panel {
  mode: ScreenMode;
  presentations?: PresItem[];
  presentation?: PresentationView | null;
  quizzes?: QuizItem[];
  game?: GameItem;
  polls?: { id: string; question: string; options: number; status: string; created: number }[];
  poll?: PollView | null;
  envelopes?: EnvItem[];
  envelope?: { id: string; title: string; phase: "coleta" | "sorteio" | "revelacao"; status: string; letters: number } | null;
  codes?: CodeItem[];
  code?: CodeItem | null;
}
interface Info {
  id: string;
  name: string;
  code: string;
  state: { mode: ScreenMode; refId: string | null; step: number; blackout: boolean; notice: string; controller: string | null; controllerName: string };
  online: boolean;
  iControl: boolean;
  panel: Panel;
}

const MODES: { k: ScreenMode; label: string; sub: string }[] = [
  { k: "inicio", label: "Tela inicial", sub: "Logo e aviso do dia" },
  { k: "slides", label: "Slides", sub: "Base, Canva ou PDF" },
  { k: "root", label: "Base Root", sub: "Quiz no telão" },
  { k: "enquete", label: "Enquete", sub: "Votos ao vivo" },
  { k: "envelope", label: "Envelope de oração", sub: "Coleta e sorteio" },
  { k: "checkin", label: "Check-in QR", sub: "Quem chegou" },
];
const MODE_LABEL = Object.fromEntries(MODES.map((m) => [m.k, m.label])) as Record<ScreenMode, string>;
const ROOT_STEPS = [
  { k: "lobby", l: "Lobby" },
  { k: "question", l: "Pergunta" },
  { k: "result", l: "Resultado" },
  { k: "leaderboard", l: "Placar" },
  { k: "podium", l: "Pódio" },
];
const PHASES = [
  { k: "coleta", l: "Coleta" },
  { k: "sorteio", l: "Sorteio" },
  { k: "revelacao", l: "Revelação" },
];
const SALA = "base21:controle-sala";
const WATCH = ["screens", "presentations", "live_moments", "live_responses", "prayer_letters", "prayer_draws", "checkins", "checkin_codes", "root_quizzes", "*"];
const vibrar = () => navigator.vibrate?.(15);

export default function Controle() {
  const [params, setParams] = useSearchParams();
  const [salaId, setSalaId] = useState(() => localStorage.getItem(SALA));
  const codigo = params.get("codigo");

  const parear = useCallback(async (code: string) => {
    const r = await callServer<Info>("screenPair", { code });
    localStorage.setItem(SALA, r.id);
    setSalaId(r.id);
    vibrar();
    toast(`Conectado ao telão · ${r.name}`);
  }, []);

  // Veio do QR do telão (/controle?codigo=1234).
  useEffect(() => {
    if (!codigo) return;
    parear(codigo)
      .catch((e) => toast(e instanceof Error ? e.message : "Não deu para parear."))
      .finally(() => setParams({}, { replace: true }));
  }, [codigo, parear, setParams]);

  const sair = () => {
    localStorage.removeItem(SALA);
    setSalaId(null);
  };

  if (!salaId) return <Parear onCode={parear} />;
  return <Remoto salaId={salaId} onSair={sair} />;
}

// ---------------------------------------------------------------- parear

function Parear({ onCode }: { onCode: (code: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lendo, setLendo] = useState(false);

  const enviar = async (c: string) => {
    if (c.length !== 4) return setErr("O código tem 4 números.");
    setBusy(true);
    setErr("");
    try {
      await onCode(c);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu para parear.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="controle px">
      <header className="row" style={{ gap: 8, paddingTop: 12 }}>
        <BackButton />
        <h1 className="title-l" style={{ margin: 0, fontSize: 24 }}>CONTROLE REMOTO</h1>
      </header>
      <div className="stack" style={{ gap: 16, marginTop: 8 }}>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          No computador do telão, abra <b style={{ color: "var(--text)" }}>{location.host}/telao</b> e deixe em tela cheia. Depois digite aqui o código que aparece lá.
        </p>
        <form
          className="stack"
          style={{ gap: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            enviar(code);
          }}
        >
          <label htmlFor="ctl-code" className="eyebrow">Código do telão</label>
          <input
            id="ctl-code"
            className="ctl-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={4}
            value={code}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 4);
              setCode(v);
              setErr("");
              if (v.length === 4) enviar(v);
            }}
            aria-describedby={err ? "ctl-err" : undefined}
            aria-invalid={!!err}
          />
          {err && <div id="ctl-err" role="alert" style={{ color: "var(--root-orange)", fontWeight: 600, fontSize: 14 }}>{err}</div>}
          <button type="submit" className="cta" disabled={busy || code.length !== 4}>{busy ? "Conectando..." : "Conectar"}</button>
        </form>
        <button type="button" className="pill outline" style={{ minHeight: 48 }} onClick={() => setLendo(true)}>
          <QrCode size={18} aria-hidden="true" /> Ler o QR do telão
        </button>
      </div>
      {lendo && (
        <LerQR
          onClose={() => setLendo(false)}
          onCode={(c) => {
            setLendo(false);
            setCode(c);
            enviar(c);
          }}
        />
      )}
    </main>
  );
}

/** Câmera para ler o QR que aparece no telão. */
function LerQR({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [aviso, setAviso] = useState("Aponte para o QR que aparece no telão.");
  useEffect(() => {
    if (!video.current) return;
    let done = false;
    const sc = new QrScanner(
      video.current,
      (r) => {
        if (done) return;
        const m = /\/controle\?codigo=(\d{4})/.exec(r.data);
        if (!m) return setAviso("Esse QR não é o do telão.");
        done = true;
        sc.stop();
        onCode(m[1]);
      },
      { preferredCamera: "environment", highlightScanRegion: false, highlightCodeOutline: false, maxScansPerSecond: 8 },
    );
    sc.start().catch(() => setAviso("Não deu para abrir a câmera. Digite o código."));
    return () => sc.destroy();
  }, [onCode]);
  return (
    <div className="ctl-scan" role="dialog" aria-modal="true" aria-label="Ler o QR do telão">
      <video ref={video} muted playsInline />
      <div className="ctl-scan-bar">
        <span>{aviso}</span>
        <button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={22} /></button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- controle

function Remoto({ salaId, onSair }: { salaId: string; onSair: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [conn, setConn] = useState<"ok" | "caiu">("ok");
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const loading = useRef(false);
  const again = useRef(false);
  useWakeLock(true);

  const load = useCallback(async () => {
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    try {
      setInfo(await callServer<Info>("screenGet", { id: salaId }));
      setConn("ok");
    } catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 404) {
        toast("Esse telão não existe mais. Pareie de novo.");
        onSair();
      } else if (st === 403) {
        toast("Sua conta não tem a tag para controlar o telão.");
        nav("/perfil");
      } else setConn("caiu");
    } finally {
      loading.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(load, 60);
      }
    }
  }, [salaId, onSair, nav]);

  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = onTopics((topics) => {
      if (!topics.some((x) => WATCH.includes(x) || x.startsWith("root_"))) return;
      if (t) clearTimeout(t);
      t = setTimeout(load, 80);
    });
    const safety = setInterval(load, 10_000);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      off();
      clearInterval(safety);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  const cmd = useCallback(
    async (c: string, args: Record<string, unknown> = {}) => {
      setBusy(true);
      try {
        setInfo(await callServer<Info>("screenCmd", { id: salaId, cmd: c, ...args }));
        setConn("ok");
        return true;
      } catch (e) {
        const st = (e as { status?: number }).status;
        if (st === 0) setConn("caiu");
        toast(e instanceof Error ? e.message : "Não deu para mandar o comando.");
        if (st === 409) load();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [salaId, load],
  );

  const assumir = async () => {
    try {
      setInfo(await callServer<Info>("screenTake", { id: salaId }));
      vibrar();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não deu para assumir.");
    }
  };

  if (!info) {
    return (
      <main className="controle px" aria-busy="true">
        <Topo info={null} conn={conn} onSair={onSair} />
        <p className="muted">{conn === "caiu" ? "Reconectando..." : "Conectando ao telão..."}</p>
      </main>
    );
  }

  const st = info.state;
  const p = info.panel;
  const travado = !info.iControl;
  const nav2 = navInfo(info);

  return (
    <main className="controle">
      <Topo info={info} conn={conn} onSair={onSair} />
      <div className="ctl-body px">
        {travado && (
          <div className="card row" style={{ gap: 12, justifyContent: "space-between", border: "1.5px solid var(--sand)" }} role="status">
            <span style={{ fontWeight: 700 }}>Controlado por {st.controllerName || "outra pessoa"}</span>
            <button type="button" className="pill lime sm" onClick={assumir}>Assumir controle</button>
          </div>
        )}

        <div className="ctl-modes" role="group" aria-label="O que mostrar no telão">
          {MODES.map((m) => {
            const on = st.mode === m.k;
            return (
              <button
                key={m.k}
                type="button"
                className={`ctl-mode${on ? " on" : ""}`}
                aria-pressed={on}
                disabled={travado || busy}
                onClick={() => {
                  vibrar();
                  cmd("set_mode", { mode: m.k });
                }}
              >
                <span className="l">{m.label}</span>
                <span className="s">{on ? "NO TELÃO" : m.sub}</span>
              </button>
            );
          })}
        </div>

        <section className="ctl-panel" aria-label={`No telão agora: ${MODE_LABEL[st.mode]}`}>
          <div className="ctl-eyebrow">No telão agora · {MODE_LABEL[st.mode]}</div>
          <fieldset disabled={travado} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {st.mode === "inicio" && <PainelInicio notice={st.notice} cmd={cmd} />}
            {st.mode === "slides" && <PainelSlides p={p} step={st.step} refId={st.refId} cmd={cmd} />}
            {st.mode === "root" && <PainelRoot p={p} cmd={cmd} />}
            {st.mode === "enquete" && <PainelEnquete p={p} refId={st.refId} cmd={cmd} />}
            {st.mode === "envelope" && <PainelEnvelope p={p} cmd={cmd} />}
            {st.mode === "checkin" && <PainelCheckin p={p} refId={st.refId} cmd={cmd} />}
          </fieldset>
        </section>

        <button
          type="button"
          className="switch ctl-black"
          role="switch"
          aria-checked={st.blackout}
          disabled={travado}
          onClick={() => {
            vibrar();
            cmd("blackout", { on: !st.blackout });
          }}
        >
          Tela preta (pausar projeção)
          <span className="track" aria-hidden="true" />
        </button>

        <EncerrarTudo disabled={travado || busy} onConfirm={() => cmd("end_all")} />
      </div>

      <div className="ctl-nav">
        <button
          type="button"
          className="ctl-btn"
          disabled={travado || busy || !nav2.prev}
          onClick={() => {
            vibrar();
            cmd("prev");
          }}
        >
          <ChevronLeft size={30} aria-hidden="true" />
          <span>{nav2.prevLabel}</span>
        </button>
        <button
          type="button"
          className="ctl-btn lime"
          disabled={travado || busy || !nav2.next}
          onClick={() => {
            vibrar();
            cmd("next");
          }}
        >
          <ChevronRight size={30} aria-hidden="true" />
          <span>{nav2.nextLabel}</span>
        </button>
      </div>
    </main>
  );
}

/**
 * Encerra tudo o que está ao vivo (enquete, quiz, pergunta, aviso, envelope e Base Root)
 * e volta o telão para a tela inicial. Pede um segundo toque para confirmar.
 */
function EncerrarTudo({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => Promise<boolean> }) {
  const [armado, setArmado] = useState(false);
  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 5000);
    return () => clearTimeout(t);
  }, [armado]);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <button
        type="button"
        className={`ctl-endall${armado ? " armado" : ""}`}
        disabled={disabled}
        onClick={async () => {
          vibrar();
          if (!armado) return setArmado(true);
          setArmado(false);
          if (await onConfirm()) toast("Tudo encerrado. O telão voltou para a tela inicial.");
        }}
      >
        <Power size={18} aria-hidden="true" />
        {armado ? "Toque de novo para encerrar tudo" : "Encerrar tudo ao vivo"}
      </button>
      <span className="ctl-meta" aria-live="polite">
        {armado ? "Encerra enquete, quiz, pergunta, aviso, envelope e Base Root." : "Fecha todos os momentos ao vivo e o Base Root."}
      </span>
    </div>
  );
}

/** O que os botões Voltar e Avançar fazem em cada modo. */
function navInfo(info: Info) {
  const st = info.state;
  const p = info.panel;
  const off = { prev: false, next: false, prevLabel: "Voltar", nextLabel: "Avançar" };
  if (st.mode === "slides") {
    const total = p.presentation?.slides.length ?? 0;
    return { ...off, prev: total > 0 && st.step > 0, next: total > 0 && st.step < total - 1 };
  }
  if (st.mode === "root") {
    const g = p.game;
    if (!g) return off;
    const label = { lobby: "Começar", question: "Fechar pergunta", result: "Placar", leaderboard: g.index >= g.total - 1 ? "Pódio" : "Próxima", podium: "Encerrar" }[g.status] ?? "Avançar";
    return { ...off, next: true, nextLabel: label };
  }
  if (st.mode === "enquete") {
    const poll = p.poll;
    if (!poll) return off;
    const open = poll.status === "live";
    return { prev: !open, next: open, prevLabel: "Reabrir", nextLabel: "Encerrar votação" };
  }
  if (st.mode === "envelope") {
    const e = p.envelope;
    if (!e || e.phase === "revelacao") return off;
    return { ...off, next: true, nextLabel: e.phase === "coleta" ? "Sorteio" : "Revelação" };
  }
  return off;
}

function Topo({ info, conn, onSair }: { info: Info | null; conn: "ok" | "caiu"; onSair: () => void }) {
  const status =
    conn === "caiu" ? { dot: "var(--live)", t: "Reconectando...", pulse: true }
    : !info ? { dot: "var(--text-3)", t: "Conectando...", pulse: true }
    : !info.online ? { dot: "var(--sand)", t: `Telão desligado ou sem internet · ${info.name}`, pulse: false }
    : { dot: "var(--lime)", t: `Conectado ao telão · ${info.name}`, pulse: true };
  return (
    <header className="ctl-top">
      <div className="row" style={{ gap: 6 }}>
        <BackButton />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="ctl-title">CONTROLE REMOTO</h1>
          <div className="row" style={{ gap: 8, fontSize: 13, color: "var(--text-2)" }} role="status" aria-live="polite">
            <span className={status.pulse ? "ctl-dot live" : "ctl-dot"} style={{ background: status.dot }} aria-hidden="true" />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{status.t}</span>
          </div>
        </div>
        <button type="button" className="pill outline sm" onClick={onSair} aria-label="Trocar de telão">Trocar</button>
      </div>
    </header>
  );
}

type Cmd = (c: string, args?: Record<string, unknown>) => Promise<boolean>;

function PainelInicio({ notice, cmd }: { notice: string; cmd: Cmd }) {
  const [t, setT] = useState(notice);
  useEffect(() => setT(notice), [notice]);
  return (
    <>
      <div className="ctl-text">Tela de boas-vindas com a logo da Base e o aviso do dia.</div>
      <label htmlFor="ctl-aviso" className="ctl-label">Aviso do dia</label>
      <textarea id="ctl-aviso" className="field" rows={2} maxLength={140} placeholder="Ex.: Hoje tem Base Root depois da lição!" value={t} onChange={(e) => setT(e.target.value)} />
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="pill lime sm" disabled={t.trim() === notice} onClick={() => cmd("notice", { text: t })}>Mostrar no telão</button>
        {notice && <button type="button" className="pill outline sm" onClick={() => cmd("notice", { text: "" })}>Tirar aviso</button>}
      </div>
    </>
  );
}

function PainelSlides({ p, step, refId, cmd }: { p: Panel; step: number; refId: string | null; cmd: Cmd }) {
  const list = p.presentations ?? [];
  const pres = p.presentation;
  const total = pres?.slides.length ?? 0;
  const i = Math.min(step, Math.max(0, total - 1));
  return (
    <>
      {list.length ? (
        <div role="radiogroup" aria-label="Apresentações" className="stack" style={{ gap: 6 }}>
          {list.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={x.id === refId} className={`ctl-item${x.id === refId ? " on" : ""}`} onClick={() => cmd("select", { refId: x.id })}>
              <span className="proj-src">{SOURCE_LABEL[x.source]}</span>
              <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                <b className="ellipsis">{x.title}</b>
                <span className="ctl-meta">{x.count} {x.count === 1 ? "slide" : "slides"}{x.createdBy ? ` · ${x.createdBy}` : ""}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="ctl-text">Nenhuma apresentação ainda.</div>
      )}
      <Link to="/slides" className="ctl-add"><Plus size={16} aria-hidden="true" /> Nova apresentação (Base, Canva ou PDF)</Link>
      {pres && total > 0 && (
        <>
          <div className="row" style={{ gap: 8 }}>
            <img className="ctl-thumb" src={fileUrl(pres.slides[i])} alt={`Slide ${i + 1} no telão`} />
            {pres.slides[i + 1] && <img className="ctl-thumb next" src={fileUrl(pres.slides[i + 1])} alt={`Próximo: slide ${i + 2}`} />}
          </div>
          <div className="ctl-text">
            Slide {i + 1} de {total}{i + 1 < total ? ` · próximo: ${i + 2}` : " · último"}
          </div>
        </>
      )}
    </>
  );
}

function PainelRoot({ p, cmd }: { p: Panel; cmd: Cmd }) {
  const [sel, setSel] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const g = p.game;
  if (g) {
    const idx = ROOT_STEPS.findIndex((s) => s.k === g.status);
    return (
      <>
        <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
          <b style={{ fontSize: 15 }}>{g.title}</b>
          <button type="button" className="pill outline sm" style={{ color: "var(--root-orange)" }} onClick={() => cmd("end_quiz")}>Encerrar</button>
        </div>
        <div className="ctl-text">
          Código {g.code} · {g.players} {g.players === 1 ? "jogando" : "jogando"}{g.index >= 0 ? ` · pergunta ${g.index + 1} de ${g.total}` : ""}
        </div>
        <ol className="ctl-steps" aria-label="Etapas do jogo">
          {ROOT_STEPS.map((s, i) => (
            <li key={s.k} className={i === idx ? "on" : i < idx ? "done" : ""} aria-current={i === idx ? "step" : undefined}>{s.l}</li>
          ))}
        </ol>
        <div className="ctl-meta">Use Avançar para passar de etapa.</div>
      </>
    );
  }
  const quizzes = p.quizzes ?? [];
  return (
    <>
      <b style={{ fontSize: 15 }}>Qual quiz vai passar?</b>
      {quizzes.length ? (
        <div role="radiogroup" aria-label="Quizzes criados" className="stack" style={{ gap: 6 }}>
          {quizzes.map((q) => (
            <button
              key={q.id}
              type="button"
              role="radio"
              aria-checked={sel === q.id}
              className={`ctl-item${sel === q.id ? " on" : ""}`}
              onClick={() => {
                setSel(q.id);
                setErr(false);
              }}
            >
              <span className="ctl-radio" aria-hidden="true" />
              <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                <b className="ellipsis">{q.title}</b>
                <span className="ctl-meta">
                  {q.questions} {q.questions === 1 ? "pergunta" : "perguntas"} · {q.by || "sem autor"} · {new Date(q.created).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="ctl-text">Nenhum quiz criado ainda. Crie em Base Root.</div>
      )}
      {err && <div role="alert" style={{ color: "var(--root-orange)", fontWeight: 600, fontSize: 13 }}>Escolha um quiz primeiro</div>}
      <button
        type="button"
        className="cta"
        onClick={() => {
          if (!sel) return setErr(true);
          vibrar();
          cmd("start_quiz", { quizId: sel });
        }}
      >
        Liberar no telão e nos celulares
      </button>
      <div className="ctl-meta">Enquanto ninguém escolhe, o telão mostra "Base Root · Já já começa!".</div>
    </>
  );
}

function PainelEnquete({ p, refId, cmd }: { p: Panel; refId: string | null; cmd: Cmd }) {
  const [criando, setCriando] = useState(false);
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const poll = p.poll;
  const polls = p.polls ?? [];

  if (criando || (!poll && !polls.length)) {
    const ok = q.trim() && opts.filter((o) => o.trim()).length >= 2;
    return (
      <form
        className="stack"
        style={{ gap: 8 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok) return;
          if (await cmd("poll_new", { question: q, options: opts.map((o) => o.trim()).filter(Boolean) })) {
            setCriando(false);
            setQ("");
            setOpts(["", ""]);
          }
        }}
      >
        <label htmlFor="ctl-q" className="ctl-label">Pergunta</label>
        <input id="ctl-q" className="field" maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: Qual dia da lição mais falou com você?" />
        {opts.map((o, i) => (
          <div key={i} className="row" style={{ gap: 6 }}>
            <input
              className="field"
              aria-label={`Opção ${i + 1}`}
              maxLength={80}
              value={o}
              placeholder={`Opção ${i + 1}`}
              onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {opts.length > 2 && (
              <button type="button" className="icon-btn" aria-label={`Tirar opção ${i + 1}`} onClick={() => setOpts(opts.filter((_, j) => j !== i))}><X size={18} /></button>
            )}
          </div>
        ))}
        {opts.length < 4 && <button type="button" className="ctl-add" onClick={() => setOpts([...opts, ""])}><Plus size={16} aria-hidden="true" /> Opção</button>}
        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="pill lime sm" disabled={!ok}>Lançar no telão</button>
          {(poll || polls.length > 0) && <button type="button" className="pill outline sm" onClick={() => setCriando(false)}>Cancelar</button>}
        </div>
      </form>
    );
  }

  return (
    <>
      {poll ? (
        <>
          <b style={{ fontSize: 15 }}>{poll.question}</b>
          <div className="stack" style={{ gap: 4 }}>
            {poll.options.map((o, i) => {
              const pct = poll.total ? Math.round((poll.counts[i] / poll.total) * 100) : 0;
              return (
                <div key={i} className="opt dark" style={{ minHeight: 36 }}>
                  <span className="bar" style={{ ["--p" as string]: pct / 100 }} />
                  <span className="lbl">{o}</span>
                  <span className="pct">{poll.counts[i]}</span>
                </div>
              );
            })}
          </div>
          <div className="ctl-text">{poll.total} {poll.total === 1 ? "voto" : "votos"} · {poll.status === "live" ? "votação aberta" : "votação encerrada"}</div>
          {poll.kind === "enquete" && (
            <>
              <div className="row" style={{ gap: 8 }}>
                {poll.status === "live" ? (
                  <button type="button" className="pill sand sm" onClick={() => cmd("poll_toggle", { open: false })}>Encerrar votação</button>
                ) : (
                  <button type="button" className="pill sand sm" onClick={() => cmd("poll_toggle", { open: true })}>Reabrir</button>
                )}
              </div>
              <button type="button" className="switch inline" role="switch" aria-checked={poll.showResults} onClick={() => cmd("poll_toggle", { showResults: !poll.showResults })}>
                <span className="track" aria-hidden="true" /> Mostrar o resultado no telão
              </button>
            </>
          )}
        </>
      ) : (
        <div className="ctl-text">Escolha uma enquete ou crie uma rápida.</div>
      )}
      {polls.length > 0 && (
        <details className="ctl-more">
          <summary>Outras enquetes ({polls.length})</summary>
          <div role="radiogroup" aria-label="Enquetes criadas" className="stack" style={{ gap: 6, marginTop: 8 }}>
            {polls.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={x.id === refId} className={`ctl-item${x.id === refId ? " on" : ""}`} onClick={() => cmd("select", { refId: x.id })}>
                <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                  <b className="ellipsis">{x.question}</b>
                  <span className="ctl-meta">{x.options} opções · {x.status === "live" ? "aberta" : "encerrada"}</span>
                </span>
              </button>
            ))}
          </div>
        </details>
      )}
      <button type="button" className="ctl-add" onClick={() => setCriando(true)}><Plus size={16} aria-hidden="true" /> Criar enquete rápida</button>
    </>
  );
}

function PainelEnvelope({ p, cmd }: { p: Panel; cmd: Cmd }) {
  const e = p.envelope;
  const list = p.envelopes ?? [];
  if (!e) {
    return (
      <>
        <div className="ctl-text">Abra um envelope novo: os jovens escrevem o pedido no app e cada envelope sobe no telão.</div>
        <button type="button" className="cta" onClick={() => cmd("envelope_new", {})}>Abrir envelope novo</button>
        {list.length > 0 && (
          <details className="ctl-more">
            <summary>Envelopes anteriores ({list.length})</summary>
            <div className="stack" style={{ gap: 6, marginTop: 8 }}>
              {list.map((x) => (
                <button key={x.id} type="button" className="ctl-item" onClick={() => cmd("select", { refId: x.id })}>
                  <span className="stack" style={{ gap: 0 }}>
                    <b>{x.title}</b>
                    <span className="ctl-meta">{new Date(x.created).toLocaleDateString("pt-BR")} · {PHASES.find((f) => f.k === x.phase)?.l ?? x.phase}</span>
                  </span>
                </button>
              ))}
            </div>
          </details>
        )}
      </>
    );
  }
  const idx = PHASES.findIndex((f) => f.k === e.phase);
  return (
    <>
      <b style={{ fontSize: 15 }}>{e.title}</b>
      <ol className="ctl-steps three" aria-label="Fases do envelope">
        {PHASES.map((f, i) => (
          <li key={f.k} className={i === idx ? "on" : i < idx ? "done" : ""} aria-current={i === idx ? "step" : undefined}>{f.l}</li>
        ))}
      </ol>
      <div className="ctl-text">{e.letters} {e.letters === 1 ? "pedido" : "pedidos"} no telão</div>
      {e.phase === "coleta" && (
        <button type="button" className="pill sand sm" disabled={e.letters < 2} onClick={() => cmd("envelope_phase", { phase: "sorteio" })}>
          {e.letters < 2 ? "Precisa de 2 pedidos para sortear" : "Fazer o sorteio no telão"}
        </button>
      )}
      {e.phase === "sorteio" && (
        <button type="button" className="pill sand sm" onClick={() => cmd("envelope_phase", { phase: "revelacao" })}>Liberar a revelação</button>
      )}
      {e.phase === "revelacao" && <div className="ctl-meta">Cada um já pode raspar e ver quem escreveu o pedido.</div>}
    </>
  );
}

function PainelCheckin({ p, refId, cmd }: { p: Panel; refId: string | null; cmd: Cmd }) {
  const codes = p.codes ?? [];
  const STATUS: Record<string, string> = { no_ar: "no ar", agendado: "agendado", encerrado: "encerrado", rascunho: "rascunho" };
  const ORDEM: Record<string, number> = { no_ar: 0, agendado: 1, encerrado: 2 };
  return (
    <>
      {p.code ? (
        <>
          <b style={{ fontSize: 15 }}>QR: {p.code.name} · +{p.code.points} pts</b>
          <div className="ctl-text">{p.code.count} já chegaram · QR troca a cada 30 s</div>
        </>
      ) : (
        <div className="ctl-text">Escolha qual QR mostrar.</div>
      )}
      {codes.length ? (
        <div role="radiogroup" aria-label="QR Codes de check-in" className="stack" style={{ gap: 6 }}>
          {codes
            .filter((c) => c.status !== "rascunho")
            .sort((a, b) => (ORDEM[a.status] ?? 9) - (ORDEM[b.status] ?? 9))
            .slice(0, 8)
            .map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={c.id === refId} className={`ctl-item${c.id === refId ? " on" : ""}`} onClick={() => cmd("select", { refId: c.id })}>
              <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                <b className="ellipsis">{c.name}</b>
                <span className="ctl-meta">+{c.points} pts · {STATUS[c.status] ?? c.status} · {c.count} check-ins</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="ctl-text">Nenhum QR criado ainda.</div>
      )}
      <Link to="/checkin/admin" className="ctl-add"><Plus size={16} aria-hidden="true" /> Criar QR de check-in</Link>
    </>
  );
}
