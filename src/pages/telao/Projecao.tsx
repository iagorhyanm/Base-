import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize } from "lucide-react";
import { callServer, MODE, onTopics, serverNow } from "../../data/store";
import { fileUrl } from "../../data/api";
import { Logo } from "../../components/Logo";
import { Stage } from "../root/common";
import { RootLogo, useRootGame } from "../root/common";
import { RootScreens } from "../root/RootTelao";
import { CheckinPainel, type TokenResp } from "../checkin/CheckinExibir";
import { qrDataUrl } from "../checkin/common";
import { EnvelopeTelao, type EnvelopeView } from "./EnvelopeTelao";
import { useWakeLock } from "./useWakeLock";
import TelaoAoVivo from "../Telao";

/**
 * TELÃO (computador ligado no projetor). Abra /telao e deixe em tela cheia.
 * Na primeira vez mostra o código de pareamento; depois mostra o que o
 * celular do professor mandar (rota /controle). Ninguém precisa clicar aqui.
 */

export type ScreenMode = "inicio" | "slides" | "root" | "enquete" | "envelope" | "checkin";

export interface PollView {
  id: string; question: string; options: string[]; counts: number[]; total: number; status: string; showResults: boolean; kind: string;
}
export interface PresentationView {
  id: string; title: string; source: "base" | "canva" | "pptx" | "pdf"; slides: string[]; created: number; createdBy: string;
}
type CheckinView = TokenResp & { okCount: number; recent: { id: string; name: string; at: number }[] };

interface ScreenView {
  id: string;
  name: string;
  code: string;
  state: { mode: ScreenMode; refId: string | null; step: number; blackout: boolean; notice: string; controllerName: string; at: number };
  content: { presentation?: PresentationView | null; gameId?: string | null; poll?: PollView | null; envelope?: EnvelopeView | null; checkin?: CheckinView | null };
  serverNow: number;
}

export const SOURCE_LABEL: Record<PresentationView["source"], string> = { base: "BASE", canva: "CANVA", pptx: "PPT", pdf: "PDF" };

const KEY = "base21:telao-chave";
/** Dentro do Base Lyrics (programa do notebook): a chave vem no endereço e não há HUD nem pareamento. */
const PARAMS = new URLSearchParams(location.search);
export const EMBED = PARAMS.get("embed") === "1";
function screenKey() {
  const fromUrl = PARAMS.get("key");
  if (fromUrl && fromUrl.length >= 20) return fromUrl;
  let k = localStorage.getItem(KEY);
  if (!k) {
    k = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    localStorage.setItem(KEY, k);
  }
  return k;
}

const WATCH = ["screens", "presentations", "live_moments", "live_responses", "prayer_letters", "checkins", "checkin_codes", "*"];

/** Liga o telão: abre a sala e acompanha cada mudança. */
function useScreen() {
  const [view, setView] = useState<ScreenView | null>(null);
  const [err, setErr] = useState("");
  const key = useRef(screenKey());
  const busy = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (open = false) => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      setView(await callServer<ScreenView>(open ? "screenOpen" : "screenView", { key: key.current }));
      setErr("");
    } catch (e) {
      const status = (e as { status?: number }).status;
      // A sala sumiu (limpeza da Direção): abre outra.
      if (status === 404 && !open) {
        busy.current = false;
        return load(true);
      }
      setErr(e instanceof Error ? e.message : "Sem conexão com o servidor.");
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(() => load(), 60);
      }
    }
  }, []);

  useEffect(() => {
    load(true);
    const off = onTopics((topics) => {
      if (!topics.some((t) => WATCH.includes(t) || t.startsWith("root_"))) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => load(), 60);
    });
    // Reserva: se um aviso se perder, e para o servidor saber que o telão está ligado.
    const safety = setInterval(() => load(), 15_000);
    return () => {
      off();
      clearInterval(safety);
    };
  }, [load]);

  // QR do check-in: busca o próximo código quando o atual vence.
  const nextAt = view?.state.mode === "checkin" ? view.content.checkin?.nextAt : null;
  useEffect(() => {
    if (!nextAt) return;
    const t = setTimeout(() => load(), Math.max(300, nextAt - serverNow() + 300));
    return () => clearTimeout(t);
  }, [nextAt, load]);

  return { view, err };
}

/** Esconde o cursor depois de 2 s parado e mostra os botões só quando o mouse mexe. */
function useIdle(ms = 2000) {
  const [active, setActive] = useState(true);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setActive(true);
      clearTimeout(t);
      t = setTimeout(() => setActive(false), ms);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, [ms]);
  return active;
}

export default function Projecao() {
  const { view, err } = useScreen();
  const active = useIdle();
  useWakeLock(true);

  useEffect(() => {
    document.title = "Telão · Base";
  }, []);

  const paired = !!view?.state.controllerName || EMBED;
  const st = view?.state;
  // A troca de conteúdo anima quando muda o modo ou o item escolhido.
  const swapKey = st ? `${st.mode}:${st.refId ?? ""}` : "carregando";

  return (
    <div className={`proj${active ? "" : " proj-idle"}`}>
      {!view ? (
        <Stage label="Telão">
          <div className="proj-center" style={{ gap: 24 }}>
            <Logo height={90} />
            <div style={{ fontSize: 24, color: "var(--text-3)" }}>{err || "Ligando o telão..."}</div>
          </div>
        </Stage>
      ) : !paired ? (
        <Pareamento view={view} />
      ) : (
        <div key={swapKey} className="proj-swap">
          <Conteudo view={view} />
        </div>
      )}

      <div className={`proj-black${st?.blackout ? " on" : ""}`} aria-hidden={!st?.blackout}>
        <span>projeção pausada</span>
      </div>

      {view && paired && !EMBED && (
        <div className="proj-hud" aria-hidden={!active}>
          <span>{view.name} · código <b>{view.code}</b>{view.state.controllerName ? ` · controlado por ${view.state.controllerName}` : ""}</span>
          <TelaCheia />
        </div>
      )}
      {view && !paired && !EMBED && (
        <div className="proj-hud" aria-hidden={!active}>
          <span />
          <TelaCheia />
        </div>
      )}
    </div>
  );
}

function TelaCheia() {
  if (!document.fullscreenEnabled) return null;
  return (
    <button
      type="button"
      className="pill outline sm"
      onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
    >
      <Maximize size={16} aria-hidden="true" /> Tela cheia
    </button>
  );
}

function Pareamento({ view }: { view: ScreenView }) {
  const [img, setImg] = useState("");
  const url = `${location.origin}/controle?codigo=${view.code}`;
  useEffect(() => {
    qrDataUrl(url, 600).then(setImg).catch(() => undefined);
  }, [url]);
  return (
    <Stage label="Parear o telão">
      <div style={{ height: "100%", padding: "56px 72px", display: "flex", gap: 64, alignItems: "center" }}>
        <div className="stack" style={{ flex: 1, gap: 22 }}>
          <Logo height={56} style={{ alignSelf: "flex-start" }} />
          <div style={{ fontSize: 18, fontWeight: 800, color: "var(--lime)", letterSpacing: 1, textTransform: "uppercase" }}>Telão · {view.name}</div>
          <h1 style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 64, lineHeight: 0.95, letterSpacing: -2, margin: 0 }}>
            CONECTE O<br />CONTROLE REMOTO
          </h1>
          <div style={{ fontSize: 22, lineHeight: 1.45, color: "var(--text-3)", maxWidth: 560 }}>
            No celular, abra o app da Base, entre em <b style={{ color: "var(--text)" }}>Controle remoto</b> e digite o código ou leia o QR.
          </div>
          <div className="row" style={{ gap: 14 }} aria-label={`Código ${view.code.split("").join(" ")}`}>
            {view.code.split("").map((d, i) => (
              <span key={i} className="proj-digit">{d}</span>
            ))}
          </div>
          {MODE === "demo" && <span className="tag" style={{ alignSelf: "flex-start" }}>modo demo · abra /controle em outra aba</span>}
        </div>
        <div style={{ padding: 22, borderRadius: 28, background: "var(--text)" }}>
          {img && <img src={img} alt="QR Code para parear o controle" width={360} height={360} style={{ display: "block", imageRendering: "pixelated" }} />}
        </div>
      </div>
    </Stage>
  );
}

function Conteudo({ view }: { view: ScreenView }) {
  const { mode } = view.state;
  if (mode === "slides") return <Slides p={view.content.presentation ?? null} step={view.state.step} />;
  if (mode === "root") return <Root gameId={view.content.gameId ?? null} />;
  if (mode === "enquete") return <Enquete poll={view.content.poll ?? null} />;
  if (mode === "envelope") return <EnvelopeTelao env={view.content.envelope ?? null} />;
  if (mode === "checkin") return <Checkin c={view.content.checkin ?? null} />;
  return <Inicio notice={view.state.notice} />;
}

function Vazio({ titulo, texto }: { titulo: React.ReactNode; texto: string }) {
  return (
    <Stage label="Telão">
      <div className="proj-center" style={{ gap: 20, textAlign: "center" }}>
        {titulo}
        <div style={{ fontSize: 26, color: "var(--text-3)" }}>{texto}</div>
      </div>
    </Stage>
  );
}

function Inicio({ notice }: { notice: string }) {
  return (
    <Stage label="Tela inicial">
      <div className="proj-center" style={{ gap: 36, textAlign: "center", padding: "0 80px" }}>
        <Logo height={190} />
        <div style={{ fontSize: 34, fontWeight: 700, color: "var(--text-2)" }}>Escola Sabatina · bem-vindo!</div>
        {notice && (
          <div style={{ marginTop: 8, padding: "22px 34px", borderRadius: 28, background: "var(--lime)", color: "var(--on-lime)", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 40, lineHeight: 1.1, maxWidth: 1040 }}>
            {notice}
          </div>
        )}
      </div>
    </Stage>
  );
}

function Slides({ p, step }: { p: PresentationView | null; step: number }) {
  // Pré-carrega o próximo slide (e o anterior) para a troca não piscar.
  useEffect(() => {
    if (!p) return;
    [step + 1, step - 1, step + 2].forEach((i) => {
      const u = p.slides[i];
      if (u) new Image().src = fileUrl(u)!;
    });
  }, [p, step]);
  if (!p || !p.slides.length) return <Vazio titulo={<Logo height={80} />} texto="Escolha uma apresentação no controle remoto." />;
  const i = Math.min(step, p.slides.length - 1);
  return (
    <div className="proj-slide" aria-label={`${p.title}, slide ${i + 1} de ${p.slides.length}`}>
      {p.slides.map((u, j) =>
        Math.abs(j - i) <= 1 ? <img key={j} src={fileUrl(u)} alt="" aria-hidden={j !== i} className={j === i ? "on" : ""} decoding="async" /> : null,
      )}
      <div className="proj-slide-bar">
        <span className="proj-src">{SOURCE_LABEL[p.source]}</span>
        <span className="proj-slide-title">{p.title}</span>
        <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{i + 1} / {p.slides.length}</span>
      </div>
    </div>
  );
}

function Root({ gameId }: { gameId: string | null }) {
  if (!gameId) {
    return (
      <Vazio
        titulo={<RootLogo size={110} />}
        texto="Já já começa! Deixe o app da Base aberto no celular."
      />
    );
  }
  return <RootJogo gameId={gameId} />;
}

function RootJogo({ gameId }: { gameId: string }) {
  const { game } = useRootGame(gameId);
  if (!game || game.status === "ended") return <Vazio titulo={<RootLogo size={110} />} texto="Já já começa!" />;
  return (
    <Stage label="Base Root">
      <RootScreens game={game} />
    </Stage>
  );
}

function Enquete({ poll }: { poll: PollView | null }) {
  if (!poll) return <Vazio titulo={<Logo height={80} />} texto="Escolha ou crie uma enquete no controle remoto." />;
  // Quiz, pergunta aberta e aviso lançados pela tela Ao vivo: mostra como antes.
  if (poll.kind !== "enquete") return <TelaoAoVivo />;
  const pct = poll.counts.map((c) => (poll.total ? Math.round((c / poll.total) * 100) : 0));
  const open = poll.status === "live";
  return (
    <Stage label="Enquete">
      <div style={{ height: "100%", padding: "44px 64px", display: "flex", flexDirection: "column", gap: 28 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: open ? "var(--lime)" : "var(--sand)" }}>
            {open ? "Enquete · votação aberta" : "Enquete · votação encerrada"}
          </span>
          <Logo height={26} />
        </div>
        <h1 style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: poll.question.length > 70 ? 48 : 62, lineHeight: 1, letterSpacing: -1.5, margin: 0 }}>{poll.question}</h1>
        <div className="stack" style={{ gap: 16, flex: 1, justifyContent: "center" }}>
          {poll.options.map((o, i) => (
            <div key={i} className="proj-bar">
              <span className="fill" style={{ transform: `scaleX(${poll.showResults ? pct[i] / 100 : 0})` }} />
              <span className="lbl">{o}</span>
              {poll.showResults && <span className="pct">{pct[i]}%</span>}
            </div>
          ))}
        </div>
        <div className="row" style={{ justifyContent: "space-between", fontSize: 24, fontWeight: 700 }}>
          <span style={{ color: "var(--text-2)" }}>{open ? "Vote pelo app da Base" : "Obrigado por votar!"}</span>
          <span>
            <b style={{ fontFamily: "var(--font-title)", fontSize: 40, color: "var(--lime)" }}>{poll.total}</b> {poll.total === 1 ? "voto" : "votos"}
          </span>
        </div>
      </div>
    </Stage>
  );
}

function Checkin({ c }: { c: CheckinView | null }) {
  const [img, setImg] = useState("");
  const [now, setNow] = useState(serverNow());
  const token = c?.token;
  useEffect(() => {
    if (token) qrDataUrl(token).then(setImg).catch(() => undefined);
  }, [token]);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, []);
  if (!c) return <Vazio titulo={<Logo height={80} />} texto="Escolha um QR de check-in no controle remoto." />;
  return (
    <Stage label="Check-in por QR Code">
      <CheckinPainel tk={c} img={img} now={now} okCount={c.okCount} recent={c.recent} />
    </Stage>
  );
}
