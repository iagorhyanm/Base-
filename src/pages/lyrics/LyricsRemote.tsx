import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GripVertical, Monitor, Plus, Search, WifiOff, X } from "lucide-react";
// @ts-expect-error módulo JS compartilhado
import { partColor, nextRootPhase, rootActionLabel, splitLyrics } from "../../../shared/lyrics.js";
import { FundoPicker, bgOf } from "./Fundo";
import type { Command, Order, OrderItem, PhoneView } from "./types";
import "./lyrics-remote.css";

type Ack = { ok: boolean; error?: string };
const PHASES: [string, string][] = [["lobby", "Lobby"], ["pergunta", "Pergunta"], ["resultado", "Resultado"], ["placar", "Placar"], ["podio", "Pódio"]];
const PHASE = Object.fromEntries(PHASES) as Record<string, string>;
const KIND_LABEL: Record<OrderItem["kind"], string> = { musica: "Música", biblia: "Bíblia", slides: "Slides", root: "Base Root", envelope: "Ao vivo", enquete: "Ao vivo", aviso: "Aviso" };

/** O que só existe com a conta da liderança (pela internet): subir vídeo, cadastrar música, mexer na ordem. */
export interface RemoteExtras {
  videoBase?: string;
  uploadVideo?: (file: File, progress: (p: number) => void) => Promise<string>;
  saveSong?: (title: string, parts: { tag: string; text: string }[]) => Promise<void>;
  orders?: {
    load: () => Promise<Order[]>;
    save: (o: Order) => Promise<void>;
    subscribe: (fn: () => void) => () => void;
  };
}

/** Entrar sem conta: nome + PIN (o PIN só aparece no computador, nunca no telão). */
export function PinEntry({ where, connected, error, busy, onPin, children }: { where: string; connected: boolean; error: string; busy?: boolean; onPin: (pin: string, name: string) => void; children?: React.ReactNode }) {
  const [pin, setPin] = useState("");
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem("baselyrics:nome") ?? "";
    } catch {
      return "";
    }
  });
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem("baselyrics:nome", name);
    } catch {
      /* sem armazenamento */
    }
    onPin(pin, name.trim());
  };
  return (
    <main className="lr lr-pin">
      <div className="lr-brand">
        BASE <span>LYRICS</span>
      </div>
      <h1>Controle do telão</h1>
      <p className="lr-muted">Digite o PIN que aparece no computador ({where}). Ele nunca aparece no telão.</p>
      {busy ? (
        <p className="lr-muted" role="status">Conectando…</p>
      ) : (
        <form onSubmit={go} className="lr-form">
          <label className="lr-lbl">
            Seu nome
            <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Como te chamam" autoComplete="given-name" required />
          </label>
          <label className="lr-lbl">
            PIN
            <input inputMode="numeric" pattern="\d{4}" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="0000" className="lr-pin-in" aria-invalid={!!error} />
          </label>
          {error && <p className="lr-err" role="alert">{error}</p>}
          <button type="submit" className="lr-big lime" disabled={pin.length !== 4 || !name.trim() || !connected}>
            {connected ? "Entrar com PIN" : "Procurando o computador…"}
          </button>
          <p className="lr-muted small">Sem conta, você controla só este encontro: passa as telas e solta o quiz. Para cadastrar músicas, entre com a sua conta.</p>
        </form>
      )}
      {children}
    </main>
  );
}

type Tab = "aovivo" | "musicas" | "slides" | "root" | "ordem";

/** Controle pelo celular: abas Ao vivo · Músicas · Slides · Base Root · Ordem. */
export function LyricsRemote({ view, role, connected, via, send, extras = {}, onBack }: {
  view: PhoneView;
  role: "operador" | "lider";
  connected: boolean;
  via: string;
  send: (c: Command) => Promise<Ack>;
  extras?: RemoteExtras;
  onBack?: () => void;
}) {
  const [tab, setTab] = useState<Tab>(view.kind === "root" ? "root" : "aovivo");
  const [err, setErr] = useState("");
  const op = role === "operador";
  const go = async (c: Command) => {
    const r = await send(c);
    setErr(r.ok ? "" : r.error ?? "Não deu certo.");
    if (r.ok && navigator.vibrate) navigator.vibrate(8);
    return r.ok;
  };
  const tabs: [Tab, string][] = [["aovivo", "Ao vivo"], ["musicas", "Músicas"], ["slides", "Slides"], ["root", "Base Root"]];
  if (op && extras.orders) tabs.push(["ordem", "Ordem"]);
  const live = connected && view.online !== false;

  return (
    <main className="lr">
      <header className="lr-head">
        {onBack && (
          <button type="button" className="lr-back" onClick={onBack} aria-label="Voltar">
            <ChevronLeft size={20} />
          </button>
        )}
        <div>
          <small className="lr-k">BASE LYRICS</small>
          <h1>Projeção</h1>
        </div>
        <span className={`lr-air ${live ? "on" : ""}`}>
          <span className="lr-dot" /> {live ? "NO AR" : "FORA DO AR"}
        </span>
      </header>

      <section className="lr-pc">
        <Monitor size={20} aria-hidden="true" />
        <div>
          <b>{view.roomName || "Base Lyrics"} · {connected ? "conectado" : "reconectando…"}</b>
          <small>
            {view.account ? `Conta de ${view.account.split(" ")[0]} · músicas e ordem sincronizadas` : via}
            {!op && " · você é líder (passar telas e soltar o quiz)"}
          </small>
        </div>
      </section>
      {!view.online && via === "internet" && (
        <p className="lr-warn"><WifiOff size={14} /> O programa do telão está sem internet. No Wi-Fi da igreja dá para controlar direto.</p>
      )}

      <nav className="lr-tabs" role="tablist" aria-label="Partes do controle">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`${tab === id ? "on" : ""} ${id === "root" ? "root" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {err && <p className="lr-err" role="alert">{err}</p>}
      {tab === "aovivo" && <AoVivo view={view} op={op} go={go} extras={extras} />}
      {tab === "musicas" && <Musicas view={view} go={go} extras={op ? extras : {}} />}
      {tab === "slides" && <Slides view={view} go={go} />}
      {tab === "root" && <Root view={view} op={op} go={go} />}
      {tab === "ordem" && extras.orders && <Ordem view={view} go={go} orders={extras.orders} />}
    </main>
  );
}

// ---------------------------------------------------------------- Ao vivo

function AoVivo({ view, op, go, extras }: { view: PhoneView; op: boolean; go: (c: Command) => Promise<boolean>; extras: RemoteExtras }) {
  const root = view.root;
  let now = "";
  if (view.screen === "black") now = "Tela preta";
  else if (view.screen === "logo") now = "BASE.";
  else if (view.screen === "clear") now = "";
  else if (view.kind === "lyrics") now = view.current?.text ?? "Escolha uma música";
  else if (view.kind === "slides") now = `${view.deckTitle}\nslide ${view.slide + 1} de ${view.slideCount}`;
  else if (view.kind === "aviso") now = view.aviso;
  else if (view.kind === "root") now = root?.question && (root.phase === "pergunta" || root.phase === "resultado") ? root.question.text : `Base Root${root ? ` · ${PHASE[root.phase] ?? root.phase}` : ""}`;
  else if (view.kind === "envelope") now = view.cloud.envelope?.title ?? "Envelope de oração";
  else if (view.kind === "enquete") now = view.cloud.poll?.question ?? "Enquete";
  else now = "QR do check-in";
  const meta = view.kind === "lyrics" && view.songTitle ? `${view.songTitle} · tela ${view.index + 1} de ${view.parts.length}` : view.kind === "slides" ? "Slides" : "";
  const bg = view.screen === "black" ? "#000" : bgOf(view.bg).css;
  const isCloud = ["root", "envelope", "enquete", "checkin"].includes(view.kind);

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(".air")?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [view.index, view.songId]);

  const orderIdx = view.order ? view.order.items.findIndex((i) => i.id === view.orderItemId) : -1;
  const after = view.order && orderIdx >= 0 ? view.order.items[orderIdx + 1] : null;
  const videoThumb = view.videoUrl && extras.videoBase && view.videoUrl.startsWith("/api/") ? extras.videoBase + view.videoUrl : null;

  return (
    <>
      <section className="lr-live" style={{ background: bg }}>
        <span className="lr-livebadge">AO VIVO</span>
        <p className={`lr-live-t ${view.screen === "logo" ? "logo" : ""}`}>{now}</p>
        {meta && <small className="lr-live-m">{meta}</small>}
      </section>

      {view.kind === "lyrics" && view.parts.length > 0 && (
        <div className="lr-strip" ref={strip}>
          {view.parts.map((p, i) => (
            <button key={i} type="button" className={`lr-tile ${i === view.index ? "air" : ""}`} onClick={() => view.songId && go({ type: "lyrics.go", songId: view.songId, index: i })} aria-label={`Tela ${i + 1}`}>
              <span className="lr-tag" style={{ background: partColor(p.tag) }}>{p.tag || i + 1}</span>
              <span className="lr-tile-t">{p.text}</span>
            </button>
          ))}
        </div>
      )}

      <div className="lr-navrow">
        <button type="button" className="lr-big" onClick={() => go({ type: "lyrics.prev" })}>
          <ChevronLeft size={20} /> Anterior
        </button>
        <button type="button" className="lr-big lime" onClick={() => go({ type: "lyrics.next" })}>
          Próxima <ChevronRight size={20} />
        </button>
      </div>
      {isCloud && (
        <button type="button" className="lr-big" onClick={() => go({ type: "cloud.back" })}>Voltar pras letras</button>
      )}

      {op && (
        <div className="lr-modes">
          {([["black", "Tela preta"], ["logo", "Logo"], ["clear", "Limpar"]] as const).map(([m, label]) => (
            <button key={m} type="button" className={`lr-mode ${view.screen === m ? "on" : ""}`} aria-pressed={view.screen === m} onClick={() => go({ type: "screen.mode", mode: m })}>
              {label}
            </button>
          ))}
        </div>
      )}

      {op && (
        <section className="lr-card">
          <FundoPicker
            bg={view.bg}
            dim={view.dim ?? 40}
            hasVideo={!!view.videoUrl}
            videoThumb={videoThumb}
            onBg={(id) => go({ type: "screen.bg", id })}
            onDim={(level) => go({ type: "screen.dim", level })}
            onUpload={
              extras.uploadVideo
                ? async (file, progress) => {
                    const url = await extras.uploadVideo!(file, progress);
                    await go({ type: "screen.video", url });
                  }
                : undefined
            }
          />
        </section>
      )}

      {after && (
        <section className="lr-card lr-after">
          <small className="lr-k">DEPOIS DESTA {view.kind === "lyrics" ? "MÚSICA" : "PARTE"}</small>
          <button type="button" className="lr-li" onClick={() => op && go({ type: "order.goto", itemId: after.id })} disabled={!op}>
            <span className="lr-n">{orderIdx + 2}</span>
            {after.title}
            <small className="lr-muted">{KIND_LABEL[after.kind]}</small>
          </button>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Músicas

function Musicas({ view, go, extras }: { view: PhoneView; go: (c: Command) => Promise<boolean>; extras: RemoteExtras }) {
  const [q, setQ] = useState("");
  const [nova, setNova] = useState(false);
  const norm = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const list = view.songs.filter((s) => norm(s.title).includes(norm(q)));
  return (
    <>
      <div className="lr-searchrow">
        <label className="lr-search">
          <Search size={16} aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar música" aria-label="Buscar música" />
        </label>
        {extras.saveSong && (
          <button type="button" className="lr-mini lime" onClick={() => setNova(true)}>
            <Plus size={16} /> Nova
          </button>
        )}
      </div>
      {nova && extras.saveSong && <NovaMusica save={extras.saveSong} onClose={() => setNova(false)} />}
      <div className="lr-list">
        {list.map((s) => (
          <button key={s.id} type="button" className={`lr-li ${s.id === view.songId && view.kind === "lyrics" ? "on" : ""}`} onClick={() => go({ type: "lyrics.go", songId: s.id, index: 0 })}>
            <span className="lr-n">{s.type === "biblia" ? "Bb" : s.title[0]?.toUpperCase()}</span>
            {s.title}
            <small className="lr-muted">{s.count} telas</small>
          </button>
        ))}
        {!list.length && <p className="lr-muted">Nenhuma música {q ? "com esse nome" : "ainda"}.</p>}
      </div>
      {!extras.saveSong && <p className="lr-muted small">Para cadastrar músicas, entre com a sua conta da liderança.</p>}
    </>
  );
}

function NovaMusica({ save, onClose }: { save: NonNullable<RemoteExtras["saveSong"]>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const parts = useMemo(() => splitLyrics(text) as { tag: string; text: string }[], [text]);
  const ok = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await save(title.trim(), parts);
      onClose();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="lr-card lr-form" onSubmit={ok}>
      <div className="lr-row">
        <b>Nova música</b>
        <button type="button" className="lr-x" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nome da música" maxLength={80} required aria-label="Nome da música" />
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} placeholder={"Cole a letra.\nUma linha em branco separa as telas."} aria-label="Letra" required />
      <small className="lr-muted">{parts.length} telas · vai para a sua conta e aparece no computador quando ele sincronizar.</small>
      {err && <p className="lr-err" role="alert">{err}</p>}
      <button type="submit" className="lr-big lime" disabled={busy || !title.trim() || !parts.length}>{busy ? "Salvando…" : "Salvar na conta"}</button>
    </form>
  );
}

// ---------------------------------------------------------------- Slides

function Slides({ view, go }: { view: PhoneView; go: (c: Command) => Promise<boolean> }) {
  const [open, setOpen] = useState<string | null>(view.kind === "slides" ? view.deckId : null);
  if (!view.decks.length) return <p className="lr-muted">Nenhuma apresentação ainda. Suba o PDF (do Canva ou do PowerPoint) em Apresentações no app.</p>;
  return (
    <div className="lr-list">
      {view.decks.map((d) => (
        <section key={d.id} className="lr-card">
          <button type="button" className="lr-fold" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
            <b>{d.title}</b>
            <small className="lr-muted">{d.count} slides</small>
          </button>
          {open === d.id && (
            <div className="lr-slides">
              {Array.from({ length: d.count }, (_, i) => (
                <button key={i} type="button" className={`lr-slide ${view.kind === "slides" && view.deckId === d.id && view.slide === i ? "air" : ""}`} onClick={() => go({ type: "slides.go", deckId: d.id, index: i })}>
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </section>
      ))}
      <p className="lr-muted small">Tocar num slide manda ele para o telão.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Base Root

function Root({ view, op, go }: { view: PhoneView; op: boolean; go: (c: Command) => Promise<boolean> }) {
  const root = view.kind === "root" ? view.root : null;
  const [quiz, setQuiz] = useState<string | null>(root?.quizId ?? view.quizzes[0]?.id ?? null);
  const last = !!root && root.index >= root.total - 1;
  const next = root ? nextRootPhase(root.phase, last) : null;
  return (
    <>
      <section className="lr-card">
        <b>1. Qual quiz?</b>
        {!view.quizzes.length && <p className="lr-muted">Nenhum quiz. Crie no Base Root do app (as perguntas e o fundo se fazem no computador).</p>}
        <div className="lr-list" role="radiogroup" aria-label="Quiz">
          {view.quizzes.map((q) => (
            <button key={q.id} type="button" role="radio" aria-checked={quiz === q.id} className={`lr-li ${quiz === q.id ? "on" : ""}`} onClick={() => setQuiz(q.id)} disabled={!!root}>
              <span className="lr-n violet">Q</span>
              {q.title}
              <small className="lr-muted">{q.count} perguntas</small>
            </button>
          ))}
        </div>
      </section>
      {!root ? (
        <button type="button" className="lr-big violet" disabled={!quiz} onClick={() => quiz && go({ type: "root.open", quizId: quiz })}>
          Abrir Base Root no telão
        </button>
      ) : (
        <section className="lr-card lr-root">
          <div className="lr-row">
            <b>{root.title}</b>
            <span className="lr-chip">{root.players} jogando</span>
          </div>
          <p className="lr-muted small">Código {root.code} · {root.answered}/{root.players} responderam</p>
          <div className="lr-phases">
            {PHASES.map(([id, label]) => (
              <button key={id} type="button" className={root.phase === id ? "on" : ""} disabled={id !== next} onClick={() => go({ type: "root.phase", phase: id as "lobby" })}>
                {label}
              </button>
            ))}
          </div>
          {root.phase === "podio" && op ? (
            <button type="button" className="lr-big violet" onClick={() => go({ type: "root.end" })}>Encerrar quiz</button>
          ) : (
            <button type="button" className="lr-big violet" disabled={!next || next === "fim"} onClick={() => go({ type: "root.phase", phase: next as "lobby" })}>
              {rootActionLabel(root.phase, last)}
            </button>
          )}
        </section>
      )}
      {(root || view.kind === "root") && (
        <button type="button" className="lr-big" onClick={async () => (await go({ type: "root.end" })) && go({ type: "cloud.back" })}>
          Fechar Base Root e voltar pras letras
        </button>
      )}
      <p className="lr-muted small">No celular só se abre e conduz o quiz. Perguntas e o fundo do quiz se fazem no computador.</p>
    </>
  );
}

// ---------------------------------------------------------------- Ordem

const newItemId = () => Math.random().toString(36).slice(2, 12);

function Ordem({ view, go, orders }: { view: PhoneView; go: (c: Command) => Promise<boolean>; orders: NonNullable<RemoteExtras["orders"]> }) {
  const [list, setList] = useState<Order[] | null>(null);
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () => orders.load().then((l) => alive && setList(l)).catch((e) => alive && setErr((e as Error).message));
    load();
    const off = orders.subscribe(load);
    return () => {
      alive = false;
      off();
    };
  }, [orders]);

  const order = list?.find((o) => o.id === view.order?.id) ?? list?.find((o) => o.date >= today()) ?? null;
  const save = async (items: OrderItem[]) => {
    if (!order) return;
    const o = { ...order, items };
    setList((l) => l?.map((x) => (x.id === o.id ? o : x)) ?? null);
    try {
      await orders.save(o);
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  // Arrastar pela alça: acha a posição pelo meio de cada linha.
  const onDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ from: i, to: i });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag || !box.current) return;
    const rows = [...box.current.querySelectorAll<HTMLElement>(".lr-ord")];
    let to = rows.length - 1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        to = i;
        break;
      }
    }
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const onUp = () => {
    if (!drag || !order) return setDrag(null);
    const { from, to } = drag;
    setDrag(null);
    if (from === to) return;
    const items = [...order.items];
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    save(items);
  };
  const move = (i: number, d: number) => {
    if (!order) return;
    const j = i + d;
    if (j < 0 || j >= order.items.length) return;
    const items = [...order.items];
    [items[i], items[j]] = [items[j], items[i]];
    save(items);
  };

  if (!list) return <p className="lr-muted" role="status">{err || "Carregando a ordem…"}</p>;
  if (!order) return <p className="lr-muted">Nenhuma ordem do sábado. Monte em Base Lyrics, no app.</p>;

  const shown = drag ? (() => {
    const a = [...order.items];
    const [it] = a.splice(drag.from, 1);
    a.splice(drag.to, 0, it);
    return a;
  })() : order.items;

  return (
    <>
      <section className="lr-card">
        <div className="lr-row">
          <b>{order.title}</b>
          <small className="lr-muted">{order.items.length} itens</small>
        </div>
        <div ref={box} className="lr-list" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
          {shown.map((it, i) => {
            const nowItem = it.id === view.orderItemId;
            return (
              <div key={it.id} className={`lr-ord ${nowItem ? "on" : ""} ${drag && order.items[drag.from]?.id === it.id ? "drag" : ""}`}>
                <button type="button" className="lr-grip" onPointerDown={onDown(order.items.indexOf(it))} aria-label={`Arrastar ${it.title}`} onKeyDown={(e) => {
                  if (e.key === "ArrowUp") move(i, -1);
                  if (e.key === "ArrowDown") move(i, 1);
                }}>
                  <GripVertical size={16} />
                </button>
                <button type="button" className="lr-ord-t" onClick={() => go({ type: "order.goto", itemId: it.id })}>
                  <span className="lr-n">{i + 1}</span>
                  <span className="lr-ord-name">{it.title}</span>
                  {nowItem ? <span className="lr-now-b">AGORA</span> : <small className="lr-muted">{KIND_LABEL[it.kind]}</small>}
                </button>
              </div>
            );
          })}
        </div>
      </section>
      {adding ? (
        <AddItem view={view} onClose={() => setAdding(false)} onAdd={(it) => save([...order.items, it]).then(() => setAdding(false))} />
      ) : (
        <button type="button" className="lr-big" onClick={() => setAdding(true)} disabled={order.items.length >= 40}>
          <Plus size={18} /> Adicionar item
        </button>
      )}
      {err && <p className="lr-err" role="alert">{err}</p>}
      <p className="lr-muted small">Mudou aqui, muda no computador na hora. Arraste pela alça para trocar a ordem.</p>
    </>
  );
}

function AddItem({ view, onAdd, onClose }: { view: PhoneView; onAdd: (it: OrderItem) => void; onClose: () => void }) {
  const [kind, setKind] = useState<OrderItem["kind"]>("musica");
  const [ref, setRef] = useState("");
  const [title, setTitle] = useState("");
  const options: { id: string; title: string }[] =
    kind === "musica" ? view.songs.filter((s) => s.type !== "biblia") : kind === "biblia" ? view.songs.filter((s) => s.type === "biblia") : kind === "slides" ? view.decks : kind === "root" ? view.quizzes : [];
  const needsRef = ["musica", "biblia", "slides", "root"].includes(kind);
  const name = needsRef ? options.find((o) => o.id === ref)?.title ?? "" : title.trim();
  return (
    <form className="lr-card lr-form" onSubmit={(e) => {
      e.preventDefault();
      if (!name) return;
      onAdd({ id: newItemId(), kind, title: name.slice(0, 80), refId: needsRef ? ref : "", text: kind === "aviso" ? title.trim().slice(0, 200) : "" });
    }}>
      <div className="lr-row">
        <b>Adicionar item</b>
        <button type="button" className="lr-x" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
      </div>
      <select value={kind} onChange={(e) => { setKind(e.target.value as OrderItem["kind"]); setRef(""); }} aria-label="Tipo">
        <option value="musica">Música</option>
        <option value="biblia">Bíblia</option>
        <option value="slides">Slides</option>
        <option value="root">Base Root</option>
        <option value="envelope">Envelope de oração</option>
        <option value="aviso">Aviso</option>
      </select>
      {needsRef ? (
        <select value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Qual" required>
          <option value="">Escolha…</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
        </select>
      ) : (
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "aviso" ? "Texto do aviso" : "Nome do item"} maxLength={kind === "aviso" ? 200 : 80} required />
      )}
      <button type="submit" className="lr-big lime" disabled={!name}>Adicionar</button>
    </form>
  );
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
