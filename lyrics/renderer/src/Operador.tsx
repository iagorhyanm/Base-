import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Check, ChevronLeft, ChevronRight, Cloud, CloudOff, Monitor, Music, Plus, Search, Settings, Smartphone, X } from "lucide-react";
// @ts-expect-error módulo JS compartilhado
import { keyToCommand, partColor, splitLyrics, joinLyrics, nextRootPhase, rootActionLabel } from "../../../shared/lyrics.js";
import { FundoPicker } from "../../../src/pages/lyrics/Fundo";
import type { Conn } from "./conn";
import type { Command, Deck, OrderItem, Quiz, Snapshot, Song } from "./types";
import { TelaoView } from "./TelaoView";

type Tab = "musicas" | "biblia" | "slides" | "root" | "aovivo";
const TABS: [Tab, string][] = [["musicas", "Músicas"], ["biblia", "Bíblia"], ["slides", "Slides"], ["root", "Base Root"], ["aovivo", "Ao vivo"]];
const AC = ["#C6F432", "#FF7A59", "#5BC0EB", "#B69CFF"];
const CHIP = ["#C6F432", "#5BC0EB", "#FFD23F", "#B69CFF", "#FF7A59"];
const KIND_LABEL: Record<OrderItem["kind"], string> = { musica: "Música", biblia: "Bíblia", slides: "Slides", root: "Base Root", envelope: "Ao vivo", enquete: "Ao vivo", aviso: "Aviso" };
const PHASES: [string, string][] = [["lobby", "Lobby"], ["pergunta", "Pergunta"], ["resultado", "Resultado"], ["placar", "Placar"], ["podio", "Pódio"]];

const fmtDate = (d: string) => {
  const dt = new Date(`${d}T12:00:00`);
  const wd = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][dt.getDay()];
  return `${wd}, ${dt.getDate()} ${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][dt.getMonth()]}`;
};
const ago = (t: number | null) => {
  if (!t) return "nunca";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const d = new Date(t);
  return `${["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][d.getDay()]}, ${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}`;
};
const twoInitials = (name: string) => {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : p[0]?.[1] ?? "")).toUpperCase();
};
const initials = (t: string) => (t.replace(/[[\]]/g, "").trim()[0] ?? "?").toUpperCase();

declare global {
  interface Window {
    baseLyrics?: {
      displays: () => Promise<{ id: number; label: string; primary: boolean }[]>;
      openTelao: (id: number) => Promise<{ label: string }>;
      closeTelao: () => Promise<void>;
      telaoInfo: () => Promise<{ open: boolean; label: string }>;
      version: string;
    };
  }
}

export function Operador({ conn }: { conn: Conn }) {
  const snap = conn.snapshot!;
  const { state, lib, status, root } = snap;
  const [tab, setTab] = useState<Tab>("musicas");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<{ musicas: string | null; biblia: string | null; slides: string | null; root: string | null }>({ musicas: state.songId, biblia: null, slides: state.deckId, root: null });
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState<null | "login" | "settings" | "telao" | { song: Partial<Song> }>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  };
  const send = async (cmd: Command) => {
    const r = await conn.send(cmd);
    if (!r.ok) say(r.error ?? "Não deu certo.");
    return r.ok;
  };

  // Atalhos: ← → passam, 1–9 vão direto, B preta, L logo, Esc limpa. Sem animação.
  const live = useRef({ state, lib, modal });
  live.current = { state, lib, modal };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (live.current.modal || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      const cmd = keyToCommand(e.key, live.current.state, live.current.lib);
      if (!cmd) return;
      e.preventDefault();
      send(cmd);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Quando o telão muda de música/slides (por exemplo, pelo celular), a lista acompanha.
  useEffect(() => {
    if (state.kind === "lyrics" && state.songId) {
      const s = lib.songs[state.songId];
      if (s) setSel((x) => ({ ...x, [s.type === "biblia" ? "biblia" : "musicas"]: state.songId }));
    }
    if (state.kind === "slides" && state.deckId) setSel((x) => ({ ...x, slides: state.deckId }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.songId, state.deckId, state.kind]);

  const orders = useMemo(() => Object.values(lib.orders).sort((a, b) => a.date.localeCompare(b.date)), [lib.orders]);
  const order = (state.orderId && lib.orders[state.orderId]) || orders.find((o) => o.date >= new Date().toISOString().slice(0, 10)) || orders[orders.length - 1] || null;
  const songsOf = (type: "musica" | "biblia") =>
    Object.values(lib.songs)
      .filter((s) => (s.type ?? "musica") === type)
      .filter((s) => !q || (s.title + " " + s.author).toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  const decks = Object.values(lib.decks).filter((d) => !q || d.title.toLowerCase().includes(q.toLowerCase()));
  const quizzes = Object.values(lib.quizzes).filter((d) => !q || d.title.toLowerCase().includes(q.toLowerCase()));

  const pickOrder = (it: OrderItem) => {
    if (it.kind === "musica" || it.kind === "biblia") {
      setTab(it.kind === "biblia" ? "biblia" : "musicas");
      if (lib.songs[it.refId]) setSel((x) => ({ ...x, [it.kind === "biblia" ? "biblia" : "musicas"]: it.refId }));
    } else if (it.kind === "slides") {
      setTab("slides");
      if (lib.decks[it.refId]) setSel((x) => ({ ...x, slides: it.refId }));
    } else if (it.kind === "root") {
      setTab("root");
      if (lib.quizzes[it.refId]) setSel((x) => ({ ...x, root: it.refId }));
    } else setTab("aovivo");
    send({ type: "order.goto", itemId: it.id });
  };

  const curIdx = order ? order.items.findIndex((i) => i.id === state.orderItemId) : -1;

  return (
    <div className="op">
      {/* ------------------------------------------------ barra de cima */}
      <header className="op-top">
        <div className="op-brand">
          <span className="op-mark"><Music size={20} strokeWidth={2.4} /></span>
          <div>
            <b>BASE LYRICS</b>
            <small>Projeção da Base Jovem</small>
          </div>
        </div>
        <label className="op-pill op-order">
          <Calendar size={15} />
          <select value={order?.id ?? ""} onChange={(e) => conn.action("selectOrder", { id: e.target.value })} aria-label="Encontro do dia">
            {!orders.length && <option value="">Sem ordem do sábado</option>}
            {orders.map((o) => (
              <option key={o.id} value={o.id}>{`${o.title} · ${fmtDate(o.date)}`}</option>
            ))}
          </select>
        </label>
        <div className="op-sp" />
        {status.loggedIn && status.account && (
          <span className="op-pill op-acc" title="Músicas, ordem do sábado, slides e quizzes desta conta">
            <span className="op-av">{twoInitials(status.account)}</span>
            Conta de {status.account.split(" ")[0]}
          </span>
        )}
        <button type="button" className={`op-pill ${status.online && status.loggedIn ? "" : "warn"}`} onClick={() => setModal(status.loggedIn ? "settings" : "login")}>
          {status.loggedIn ? (status.online ? <Cloud size={15} /> : <CloudOff size={15} />) : <CloudOff size={15} />}
          <span className={`op-dot ${status.online && status.loggedIn ? "on" : "off"}`} />
          {!status.loggedIn ? "Fora da nuvem · entrar" : status.online ? (status.outbox ? `Enviando ${status.outbox}…` : "Nuvem sincronizada") : "Sem internet · modo local"}
        </button>
        {status.platform !== "web" && (
          <span className="op-pill">
            <Smartphone size={15} />
            {status.phones === 1 ? "1 controle conectado" : `${status.phones} controles conectados`}
          </span>
        )}
        <button type="button" className="op-pill icon" onClick={() => setModal("settings")} aria-label="Configurações">
          <Settings size={16} />
        </button>
        <TelaoButton onOpen={() => setModal("telao")} />
      </header>

      {/* ------------------------------------------------ esquerda */}
      <aside className="op-left">
        <div className="op-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`op-tab ${id === "root" ? "root" : ""} ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        {tab !== "aovivo" && (
          <label className="op-search">
            <Search size={15} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "root" ? "Buscar base root" : tab === "slides" ? "Buscar slides" : tab === "biblia" ? "Buscar passagem" : "Buscar músicas"} />
          </label>
        )}
        <div className="op-lib sc">
          {(tab === "musicas" || tab === "biblia") && (
            <>
              {songsOf(tab === "biblia" ? "biblia" : "musica").map((s, i) => (
                <LibItem key={s.id} on={sel[tab] === s.id} chip={CHIP[i % CHIP.length]} badge={tab === "biblia" ? "Bb" : s.key || initials(s.title)} title={s.title} meta={`${s.author ? s.author + " · " : ""}${s.parts.length} telas${s._dirty ? " · enviando" : ""}`} onClick={() => setSel((x) => ({ ...x, [tab]: s.id }))} />
              ))}
              <button type="button" className="op-add" onClick={() => setModal({ song: { type: tab === "biblia" ? "biblia" : "musica" } })}>
                <Plus size={16} /> {tab === "biblia" ? "Nova passagem" : "Nova música"}
              </button>
            </>
          )}
          {tab === "slides" &&
            (decks.length ? decks.map((d, i) => <LibItem key={d.id} on={sel.slides === d.id} chip={CHIP[(i + 1) % CHIP.length]} badge={String(d.count)} title={d.title} meta={`${d.count} slides · ${d.source.toUpperCase()}`} onClick={() => setSel((x) => ({ ...x, slides: d.id }))} />) : <p className="op-empty">Suba os slides em PDF pelo celular (Base Lyrics no app). Eles chegam aqui sozinhos.</p>)}
          {tab === "root" &&
            (quizzes.length ? quizzes.map((z, i) => <LibItem key={z.id} on={(sel.root ?? root?.quizId) === z.id} chip="#B69CFF" ring="#B69CFF" badge={`Q${i + 1}`} title={z.title} meta={`${z.questions.length} perguntas`} onClick={() => setSel((x) => ({ ...x, root: z.id }))} />) : <p className="op-empty">{status.loggedIn ? "Nenhum quiz ainda. Crie no app (Base Root)." : "Entre na conta da liderança para baixar os quizzes."}</p>)}
          {tab === "aovivo" && <p className="op-empty">Envelope de oração, enquete, check-in e avisos. Os três primeiros vêm do app da Base e precisam de internet.</p>}
        </div>
        <div className="op-order-box">
          <div className="op-order-h">
            <b>ORDEM DO SÁBADO</b>
            <small>montada no celular</small>
          </div>
          <div className="sc op-order-list">
            {order ? (
              order.items.map((it, i) => {
                const now = it.id === state.orderItemId;
                const done = curIdx >= 0 && i < curIdx;
                return (
                  <button key={it.id} type="button" className={`op-oi ${now ? "now" : ""} ${done ? "done" : ""}`} onClick={() => pickOrder(it)}>
                    <span className="op-oi-n" style={now ? { background: it.kind === "root" ? "#B69CFF" : "#C6F432", color: "#07110B" } : undefined}>
                      {done ? <Check size={12} strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="op-oi-t">{it.title}</span>
                    <span className="op-oi-k" style={{ color: it.kind === "root" ? "#B69CFF" : undefined }}>{KIND_LABEL[it.kind]}</span>
                  </button>
                );
              })
            ) : (
              <p className="op-empty">Monte a ordem pelo celular: app da Base, Base Lyrics, Montar o sábado.</p>
            )}
          </div>
        </div>
      </aside>

      {/* ------------------------------------------------ centro */}
      <main className="op-center sc">
        {(tab === "musicas" || tab === "biblia") && <SongCenter snap={snap} song={sel[tab] ? lib.songs[sel[tab]!] : null} send={send} onEdit={(s) => setModal({ song: s })} />}
        {tab === "slides" && <SlidesCenter snap={snap} deck={sel.slides ? lib.decks[sel.slides] : null} send={send} />}
        {tab === "root" && <RootCenter snap={snap} quiz={lib.quizzes[sel.root ?? root?.quizId ?? ""] ?? quizzes[0] ?? null} send={send} />}
        {tab === "aovivo" && <AoVivoCenter snap={snap} send={send} item={order?.items.find((i) => i.id === state.orderItemId) ?? null} />}
      </main>

      {/* ------------------------------------------------ direita */}
      <aside className="op-right sc">
        <div className="op-now-h">
          <span className="op-live-dot" />
          <b>NO TELÃO AGORA</b>
          <small>{nowLabel(snap)}</small>
        </div>
        <div className="op-preview">
          <TelaoView snap={snap} />
        </div>
        {state.kind === "root" ? <RootControls snap={snap} send={send} quiz={lib.quizzes[sel.root ?? ""] ?? null} /> : <TextControls snap={snap} send={send} conn={conn} />}
        <div className="op-sp" />
        <QrCard status={status} />
      </aside>

      {/* ------------------------------------------------ rodapé */}
      <footer className="op-foot">
        <span><kbd>←</kbd> <kbd>→</kbd> passar tela</span>
        <span><kbd>1–9</kbd> ir direto</span>
        <span><kbd>B</kbd> tela preta</span>
        <span><kbd>L</kbd> logo</span>
        <span><kbd>Esc</kbd> limpar</span>
        <div className="op-sp" />
        <span className={status.online ? "" : "warn"}>
          {!status.loggedIn
            ? "Modo local: entre na conta para baixar letras, slides e quizzes"
            : status.online
              ? status.lastOrderChange
                ? `Ordem do sábado atualizada pelo celular ${ago(status.lastOrderChange)}`
                : `Sincronizado ${ago(status.lastSyncAt)}`
              : `Offline: usando a última cópia baixada (${ago(status.lastSyncAt)})`}
        </span>
      </footer>

      {toast && <div className="op-toast" role="status">{toast}</div>}
      {modal === "login" && <LoginModal conn={conn} onClose={() => setModal(null)} />}
      {modal === "settings" && <SettingsModal conn={conn} snap={snap} onClose={() => setModal(null)} onLogin={() => setModal("login")} />}
      {modal === "telao" && <TelaoModal onClose={() => setModal(null)} />}
      {modal && typeof modal === "object" && <SongModal conn={conn} song={modal.song} onClose={() => setModal(null)} onSaved={(s) => setSel((x) => ({ ...x, [s.type === "biblia" ? "biblia" : "musicas"]: s.id }))} />}
    </div>
  );
}

function nowLabel(snap: Snapshot) {
  const { state, lib, root } = snap;
  if (state.screen === "black") return "Tela preta";
  if (state.screen === "logo") return "Logo";
  if (state.screen === "clear") return "Tela limpa";
  if (state.kind === "lyrics") {
    const s = state.songId ? lib.songs[state.songId] : null;
    return s ? `Tela ${state.index + 1} de ${s.parts.length}` : "";
  }
  if (state.kind === "slides") {
    const d = state.deckId ? lib.decks[state.deckId] : null;
    return d ? `Slide ${state.slide + 1} de ${d.count}` : "";
  }
  if (state.kind === "root") return root ? `Base Root · ${root.phase === "lobby" ? "lobby" : `pergunta ${root.index + 1}`}` : "Base Root";
  return { aviso: "Aviso", envelope: "Envelope", enquete: "Enquete", checkin: "Check-in" }[state.kind as "aviso"] ?? "";
}

function LibItem({ on, chip, ring, badge, title, meta, onClick }: { on: boolean; chip: string; ring?: string; badge: string; title: string; meta: string; onClick: () => void }) {
  return (
    <button type="button" className={`op-li ${on ? "on" : ""}`} style={on ? { boxShadow: `inset 0 0 0 1.5px ${ring ?? "#C6F432"}` } : undefined} onClick={onClick}>
      <span className="op-li-b" style={{ background: chip }}>{badge}</span>
      <span className="op-li-t">
        <b>{title}</b>
        <small>{meta}</small>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- centro: música / passagem

function SongCenter({ snap, song, send, onEdit }: { snap: Snapshot; song: Song | null; send: (c: Command) => Promise<boolean>; onEdit: (s: Song) => void }) {
  const { state } = snap;
  if (!song) return <p className="op-empty big">Escolha uma música na lista. Um clique numa tela já projeta.</p>;
  const isLive = state.kind === "lyrics" && state.songId === song.id && state.screen === "text";
  const isBible = song.type === "biblia";
  return (
    <>
      <div className="op-ch">
        <div>
          <small className="op-kick">{isBible ? "BÍBLIA" : "LOUVOR"}{song.author ? ` · ${song.author.toUpperCase()}` : ""}</small>
          <h1>{song.title}</h1>
        </div>
        <div className="op-sp" />
        {song.key && <span className="op-chip">Tom {song.key}</span>}
        <span className="op-chip">{song.parts.length} telas</span>
        <button type="button" className="op-btn" onClick={() => onEdit(song)}>{isBible ? "Editar passagem" : "Editar letra"}</button>
      </div>
      <div className="op-tiles">
        {song.parts.map((p, i) => {
          const air = isLive && state.index === i;
          const next = state.kind === "lyrics" && state.songId === song.id && state.index + 1 === i;
          return (
            <button key={i} type="button" className={`op-tile ${air ? "air" : ""} ${next ? "next" : ""}`} onClick={() => send({ type: "lyrics.go", songId: song.id, index: i })} aria-label={`Tela ${i + 1}: ${p.tag}`}>
              <div className="op-tile-h">
                <span className="op-tag" style={{ background: partColor(p.tag) }}>{p.tag || "TELA"}</span>
                {air && <span className="op-badge live">AO VIVO</span>}
                {next && <span className="op-badge">PRÓXIMA</span>}
                <span className="op-sp" />
                <span className="op-num">{i + 1}</span>
              </div>
              <div className="op-tile-t">{p.text}</div>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- centro: slides

function SlidesCenter({ snap, deck, send }: { snap: Snapshot; deck: Deck | null; send: (c: Command) => Promise<boolean> }) {
  const { state } = snap;
  if (!deck) return <p className="op-empty big">Escolha os slides na lista.</p>;
  return (
    <>
      <div className="op-ch">
        <div>
          <small className="op-kick">SLIDES · {deck.source.toUpperCase()}</small>
          <h1>{deck.title}</h1>
        </div>
        <div className="op-sp" />
        <span className="op-chip">{deck.count} slides</span>
      </div>
      <div className="op-tiles slides">
        {deck.slides.map((src, i) => {
          const on = state.kind === "slides" && state.deckId === deck.id;
          const air = on && state.slide === i && state.screen === "text";
          const next = on && state.slide + 1 === i;
          return (
            <button key={i} type="button" className={`op-tile slide ${air ? "air" : ""} ${next ? "next" : ""}`} onClick={() => send({ type: "slides.go", deckId: deck.id, index: i })} aria-label={`Slide ${i + 1}`}>
              <img src={src} alt="" loading="lazy" />
              <div className="op-tile-h abs">
                {air && <span className="op-badge live">AO VIVO</span>}
                {next && <span className="op-badge">PRÓXIMA</span>}
                <span className="op-sp" />
                <span className="op-num">{i + 1}</span>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- centro: Base Root

function RootCenter({ snap, quiz, send }: { snap: Snapshot; quiz: Quiz | null; send: (c: Command) => Promise<boolean> }) {
  const { root, status } = snap;
  if (!quiz) return <p className="op-empty big">{status.loggedIn ? "Nenhum quiz. Crie no app da Base (Base Root)." : "Entre na conta da liderança para baixar os quizzes."}</p>;
  const thisOn = !!root && (root.quizId === quiz.id || root.title === quiz.title);
  const secs = quiz.questions[0]?.timeLimit ?? 20;
  return (
    <>
      <div className="op-ch">
        <div>
          <small className="op-kick"><span className="op-chip violet">BASE ROOT</span> QUIZ AO VIVO</small>
          <h1>{quiz.title}</h1>
        </div>
        <div className="op-sp" />
        <span className="op-chip">{quiz.questions.length} perguntas</span>
        <span className="op-chip">{secs} s por pergunta</span>
        <button type="button" className="op-btn violet" disabled={!status.online} onClick={() => send({ type: "root.open", quizId: quiz.id })}>
          <Monitor size={16} /> {thisOn ? "Abrir de novo" : "Quiz no telão"}
        </button>
      </div>
      {!status.online && <p className="op-note">Sem internet: o Base Root precisa da nuvem (os jogadores respondem pelo app). Letras e slides continuam funcionando.</p>}
      <div className="op-qs">
        {quiz.questions.map((qq, i) => {
          const air = thisOn && root!.index === i && (root!.phase === "pergunta" || root!.phase === "resultado");
          const done = thisOn && (i < root!.index || (i === root!.index && (root!.phase === "placar" || root!.phase === "podio")));
          const next = thisOn ? (root!.phase === "lobby" ? i === 0 : i === root!.index + 1 && !air) : false;
          return (
            <div key={i} className={`op-q ${air ? "air" : ""}`}>
              <div className="op-tile-h">
                <span className="op-pn">P{i + 1}</span>
                <span className="op-sp" />
                {air && <span className="op-badge live">NO TELÃO</span>}
                {done && <span className="op-badge dim">FEITA</span>}
                {next && <span className="op-badge">PRÓXIMA</span>}
              </div>
              <b className="op-q-t">{qq.text || "[Pergunta]"}</b>
              <div className="op-q-a">
                {qq.options.map((o, k) => {
                  const ok = qq.correct.includes(k);
                  return (
                    <div key={k} className={`op-a ${ok ? "ok" : ""}`}>
                      <span style={{ background: AC[k] }}>{"ABCD"[k]}</span>
                      <em>{o}</em>
                      {ok && <Check size={14} strokeWidth={3} />}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- centro: ao vivo (envelope, enquete, check-in, aviso)

function AoVivoCenter({ snap, send, item }: { snap: Snapshot; send: (c: Command) => Promise<boolean>; item: OrderItem | null }) {
  const { status, cloud, state } = snap;
  const [aviso, setAviso] = useState(item?.kind === "aviso" ? item.text || item.title : "");
  const [pq, setPq] = useState(item?.kind === "enquete" ? item.title : "");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const offline = !status.online || !status.loggedIn;
  return (
    <>
      <div className="op-ch">
        <div>
          <small className="op-kick">AO VIVO</small>
          <h1>Envelope, enquete, check-in e aviso</h1>
        </div>
      </div>
      {offline && <p className="op-note">{status.loggedIn ? "Sem internet: envelope, enquete e check-in voltam quando a conexão voltar. O aviso funciona offline." : "Entre na conta da liderança para usar envelope, enquete e check-in."}</p>}
      <div className="op-live-grid">
        <section className="op-card">
          <h3>Aviso no telão</h3>
          <textarea rows={3} value={aviso} maxLength={200} onChange={(e) => setAviso(e.target.value)} placeholder="Ex.: Lanche depois da classe!" />
          <button type="button" className="op-btn lime" disabled={!aviso.trim()} onClick={() => send({ type: "aviso.show", text: aviso })}>Mostrar aviso</button>
        </section>
        <section className="op-card">
          <h3>Envelope de oração</h3>
          <p className="op-muted">{cloud.envelope ? `${cloud.envelope.title} · ${cloud.envelope.letters} pedidos · fase ${cloud.envelope.phase}` : "Cada um escreve um pedido no app; o telão sorteia e cada um ora pelo pedido de outra pessoa."}</p>
          <div className="op-row">
            <button type="button" className="op-btn" disabled={offline} onClick={() => send({ type: "envelope.open", title: item?.kind === "envelope" ? item.title : undefined })}>Abrir envelope</button>
            <button type="button" className="op-btn lime" disabled={offline || state.kind !== "envelope"} onClick={() => send({ type: "envelope.next" })}>Próxima fase</button>
          </div>
        </section>
        <section className="op-card">
          <h3>Enquete</h3>
          <input value={pq} maxLength={140} onChange={(e) => setPq(e.target.value)} placeholder="Pergunta" />
          <div className="op-opts">
            {opts.map((o, i) => (
              <input key={i} value={o} maxLength={60} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Opção ${"ABCD"[i]}${i > 1 ? " (opcional)" : ""}`} />
            ))}
          </div>
          {cloud.poll && <p className="op-muted">No ar: {cloud.poll.question} · {cloud.poll.total} votos</p>}
          <button type="button" className="op-btn lime" disabled={offline || !pq.trim() || opts.filter((o) => o.trim()).length < 2} onClick={() => send({ type: "poll.show", question: pq.trim(), options: opts.map((o) => o.trim()).filter(Boolean) })}>Soltar enquete</button>
        </section>
        <section className="op-card">
          <h3>QR do check-in</h3>
          <p className="op-muted">{cloud.checkin ? `${cloud.checkin.okCount} check-ins` : "Mostra o QR de check-in que está no ar (criado no app)."}</p>
          <button type="button" className="op-btn lime" disabled={offline} onClick={() => send({ type: "checkin.show" })}>Mostrar QR no telão</button>
        </section>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- direita: controles

function TextControls({ snap, send, conn }: { snap: Snapshot; send: (c: Command) => Promise<boolean>; conn: Conn }) {
  const { state, lib } = snap;
  const song = state.songId ? lib.songs[state.songId] : null;
  const next = state.kind === "lyrics" ? song?.parts[state.index + 1] : null;
  const isCloud = ["root", "envelope", "enquete", "checkin"].includes(state.kind);
  return (
    <>
      <div className="op-nextrow">
        <div className="op-next">{next ? next.text : state.kind === "slides" ? "Slides" : isCloud ? "Tela do app" : "—"}</div>
        <div className="op-nav">
          <button type="button" className="op-btn" onClick={() => send({ type: "lyrics.prev" })}>
            <ChevronLeft size={16} /> Anterior
          </button>
          <button type="button" className="op-btn lime" onClick={() => send({ type: "lyrics.next" })}>
            Próxima <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {isCloud && (
        <button type="button" className="op-btn" onClick={() => send({ type: "cloud.back" })}>Voltar pras letras</button>
      )}
      <div className="op-modes">
        {([["black", "Tela preta", "tecla B"], ["logo", "Logo", "tecla L"], ["clear", "Limpar", "tecla Esc"]] as const).map(([m, label, key]) => (
          <button key={m} type="button" className={`op-mode ${state.screen === m ? "on" : ""}`} aria-pressed={state.screen === m} onClick={() => send({ type: "screen.mode", mode: m })}>
            <b>{label}</b>
            <small>{key}</small>
          </button>
        ))}
      </div>
      <div className="op-card">
        <FundoPicker
          bg={state.bg}
          dim={state.dim ?? 40}
          hasVideo={!!state.videoUrl}
          videoThumb={snap.status.videoSrc}
          onBg={(id) => send({ type: "screen.bg", id })}
          onDim={(level) => send({ type: "screen.dim", level })}
          onUpload={conn.uploadVideo}
          compact
        />
        <div className="op-row between">
          <b>Tamanho da letra</b>
          <div className="op-row">
            <button type="button" className="op-sq" onClick={() => send({ type: "screen.fontSize", size: Math.max(1, state.fontSize - 1) })} aria-label="Diminuir letra">A−</button>
            <b className="op-size">{state.fontSize}</b>
            <button type="button" className="op-sq" onClick={() => send({ type: "screen.fontSize", size: Math.min(5, state.fontSize + 1) })} aria-label="Aumentar letra">A+</button>
          </div>
        </div>
      </div>
    </>
  );
}

function RootControls({ snap, send, quiz }: { snap: Snapshot; send: (c: Command) => Promise<boolean>; quiz: Quiz | null }) {
  const { root, status } = snap;
  const last = !!root && root.index >= root.total - 1;
  const next = root ? nextRootPhase(root.phase, last) : null;
  const primary = () => {
    if (!root) return quiz && send({ type: "root.open", quizId: quiz.id });
    if (root.phase === "podio") return send({ type: "root.end" });
    return send({ type: "root.phase", phase: next });
  };
  return (
    <>
      <div className="op-steps">
        {PHASES.map(([id, label]) => (
          <button key={id} type="button" className={`op-step ${root?.phase === id ? "on" : ""}`} disabled={!root || (id !== next && id !== root.phase)} onClick={() => send({ type: "root.phase", phase: id as "lobby" })}>
            {label}
          </button>
        ))}
      </div>
      <div className="op-counters">
        <div className="op-card">
          <b className="op-big">{root?.players ?? 0}</b>
          <small>jogando agora</small>
        </div>
        <div className="op-card">
          <b className="op-big">
            {root?.answered ?? 0}/{root?.players ?? 0}
          </b>
          <small>responderam</small>
        </div>
      </div>
      <div className="op-row">
        <button type="button" className="op-btn" onClick={() => send({ type: "cloud.back" })}>Voltar pras letras</button>
        <button type="button" className="op-btn lime grow" disabled={!status.online || (!root && !quiz)} onClick={primary}>
          {rootActionLabel(root?.phase ?? "", last)} <ChevronRight size={16} />
        </button>
      </div>
      <p className="op-muted small">Participar é opcional: quem não quiser jogar só assiste no telão. Os pontos vão pro perfil de cada um no app.{root ? ` Código da sala: ${root.code}.` : ""}</p>
    </>
  );
}

// ---------------------------------------------------------------- QR do celular

function QrCard({ status }: { status: Snapshot["status"] }) {
  const cloud = !!(status.qrCloud && status.online);
  const img = cloud ? status.qrCloud : status.qrLan;
  const url = cloud ? status.cloudUrl : status.lanUrl;
  return (
    <div className="op-qr">
      {img ? <img src={img} alt="QR para controlar pelo celular" /> : <span className="op-qr-off"><Smartphone size={28} /></span>}
      <div className="op-qr-t">
        <b>Controle pelo celular</b>
        <small>{!url ? "Precisa de internet e da sala na nuvem." : "Escaneie com o app da Base. Sem conta? Use o PIN (só aparece aqui, não no telão)."}</small>
        {url && <small className="op-url">{url.replace(/^https?:\/\//, "")}</small>}
      </div>
      <div className="op-pin" aria-label={`PIN ${status.pins.leader}`}>
        <small>PIN</small>
        <b>{status.pins.leader}</b>
      </div>
    </div>
  );
}


// ---------------------------------------------------------------- telão (monitor)

function TelaoButton({ onOpen }: { onOpen: () => void }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    const t = setInterval(() => window.baseLyrics?.telaoInfo().then((i) => setLabel(i.open ? i.label : "")), 2000);
    window.baseLyrics?.telaoInfo().then((i) => setLabel(i.open ? i.label : ""));
    return () => clearInterval(t);
  }, []);
  return (
    <button type="button" className="op-pill lime" onClick={onOpen}>
      <Monitor size={16} /> {label ? `Telão: ${label}` : "Abrir telão"}
    </button>
  );
}

function TelaoModal({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<{ id: number; label: string; primary: boolean }[] | null>(null);
  useEffect(() => {
    if (window.baseLyrics) window.baseLyrics.displays().then(setList);
    else setList([]);
  }, []);
  const open = async (id: number) => {
    await window.baseLyrics!.openTelao(id);
    onClose();
  };
  return (
    <Modal title="Onde fica o telão?" onClose={onClose}>
      {list === null ? (
        <p className="op-muted">Procurando telas…</p>
      ) : window.baseLyrics ? (
        <div className="op-stack">
          {list.map((d) => (
            <button key={d.id} type="button" className="op-li" onClick={() => open(d.id)}>
              <span className="op-li-b" style={{ background: d.primary ? "#F5F0E6" : "#C6F432" }}><Monitor size={16} /></span>
              <span className="op-li-t">
                <b>{d.label}</b>
                <small>{d.primary ? "Tela deste notebook" : "Projetor ou TV"}</small>
              </span>
            </button>
          ))}
          <button type="button" className="op-btn" onClick={() => window.baseLyrics!.closeTelao().then(onClose)}>Fechar o telão</button>
          <p className="op-muted small">{window.baseLyrics.version === "navegador" ? "O telão abre numa janela nova. Clique nela uma vez para ficar em tela cheia." : "O programa lembra o monitor escolhido. No telão não aparece cursor nem moldura."}</p>
        </div>
      ) : (
        <div className="op-stack">
          <p className="op-muted">Fora do programa instalado: abra o telão numa janela e arraste para o projetor (F11 para tela cheia).</p>
          <button type="button" className="op-btn lime" onClick={() => { window.open(`/telao${location.search}`, "telao", "width=960,height=540"); onClose(); }}>Abrir telão numa janela</button>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- modais

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="op-modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`op-modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="op-row between">
          <h2>{title}</h2>
          <button type="button" className="op-sq" onClick={onClose} aria-label="Fechar"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function LoginModal({ conn, onClose }: { conn: Conn; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await conn.action("login", { email, password: pw });
      onClose();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Entrar na nuvem da Base" onClose={onClose}>
      <form className="op-stack" onSubmit={go}>
        <p className="op-muted">Use a conta do app da Base com a tag de telão (Professor, Coordenador ou Diretoria). Sem conta, letras e slides que já estão no notebook continuam funcionando.</p>
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" required autoFocus />
        <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Senha" required />
        {err && <p className="op-err">{err}</p>}
        <button type="submit" className="op-btn lime" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </Modal>
  );
}

function SettingsModal({ conn, snap, onClose, onLogin }: { conn: Conn; snap: Snapshot; onClose: () => void; onLogin: () => void }) {
  const { status } = snap;
  const [name, setName] = useState(status.room?.name ?? "Classe · Base Jovem");
  const act = async (n: string, a?: Record<string, unknown>) => {
    try {
      await conn.action(n, a);
    } catch (e) {
      alert((e as Error).message);
    }
  };
  return (
    <Modal title="Configurações" onClose={onClose}>
      <div className="op-stack">
        <div className="op-card">
          <b>Nuvem</b>
          <p className="op-muted">
            {status.loggedIn ? `Conta: ${status.account}. ${status.online ? "Conectado." : "Sem internet agora."}` : "Fora da nuvem (modo local)."}
            {status.room ? ` Sala ${status.room.code}.` : ""} Última sincronização: {ago(status.lastSyncAt)}.{status.outbox ? ` ${status.outbox} itens esperando para subir.` : ""}
          </p>
          <div className="op-row">
            {status.loggedIn ? (
              <>
                <button type="button" className="op-btn" onClick={() => act("sync")}>Sincronizar agora</button>
                {status.platform !== "web" && <button type="button" className="op-btn" onClick={() => act("logout")}>Sair da conta</button>}
              </>
            ) : (
              <button type="button" className="op-btn lime" onClick={onLogin}>Entrar</button>
            )}
          </div>
        </div>
        <div className="op-card">
          <b>Nome do encontro</b>
          <div className="op-row">
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <button type="button" className="op-btn" onClick={() => act("roomName", { name })}>Salvar</button>
          </div>
        </div>
        <div className="op-card">
          <b>PINs do controle pelo celular</b>
          <p className="op-muted">Mudam sozinhos a cada encontro. Quem entra com a conta da liderança pelo QR não precisa de PIN. PIN do líder (o do cartão): passar telas e soltar o quiz. PIN do operador: tudo, para usar no Wi-Fi da igreja quando a internet cair.</p>
          <p className="op-pins">
            Operador <b>{status.pins.op}</b> · Líder <b>{status.pins.leader}</b>
          </p>
          <button type="button" className="op-btn" onClick={() => act("newPins")}>Gerar PINs novos (desconecta os celulares)</button>
        </div>
        <p className="op-muted small">Base Lyrics {window.baseLyrics?.version ?? "(navegador)"}{status.lanUrl ? ` · celular no Wi-Fi: ${status.lanUrl}` : " · celulares pela internet"}</p>
      </div>
    </Modal>
  );
}

const TAG_OPTIONS = ["VERSO 1", "VERSO 2", "VERSO 3", "VERSO 4", "REFRÃO", "PONTE", "FINAL"];

function SongModal({ conn, song, onClose, onSaved }: { conn: Conn; song: Partial<Song>; onClose: () => void; onSaved: (s: Song) => void }) {
  const isBible = song.type === "biblia";
  const [title, setTitle] = useState(song.title ?? "");
  const [author, setAuthor] = useState(song.author ?? "");
  const [key, setKey] = useState(song.key ?? "");
  const [text, setText] = useState(song.parts ? joinLyrics(song.parts) : "");
  const [tags, setTags] = useState<Record<number, string>>({});
  const [err, setErr] = useState("");
  const parts: { tag: string; text: string }[] = useMemo(() => splitLyrics(text), [text]);
  const final = parts.map((p, i) => ({ ...p, tag: isBible ? tags[i] ?? "" : tags[i] ?? p.tag }));
  const save = async () => {
    try {
      const s = await conn.action<Song>("songSave", { id: song.id, type: song.type ?? "musica", title, author, key, parts: final });
      onSaved(s);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const del = async () => {
    if (!song.id || !confirm(`Apagar "${song.title}"?`)) return;
    await conn.action("songDelete", { id: song.id });
    onClose();
  };
  return (
    <Modal title={song.id ? (isBible ? "Editar passagem" : "Editar letra") : isBible ? "Nova passagem" : "Nova música"} onClose={onClose} wide>
      <div className="op-edit">
        <div className="op-stack">
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={isBible ? "Referência (ex.: Salmos 23:1-4)" : "Nome da música"} autoFocus />
          {!isBible && (
            <div className="op-row">
              <input value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} placeholder="Autor" />
              <input value={key} maxLength={8} onChange={(e) => setKey(e.target.value)} placeholder="Tom" style={{ width: 90 }} />
            </div>
          )}
          <textarea value={text} onChange={(e) => { setText(e.target.value); setTags({}); }} rows={16} placeholder={isBible ? "Cole o texto. Uma linha em branco separa as telas.\n\nUse uma versão de domínio público ou com licença." : "Cole a letra. Uma linha em branco separa as telas.\nUma linha como [Refrão] no começo marca a parte."} />
          <p className="op-muted small">As letras cadastradas são responsabilidade da igreja.</p>
        </div>
        <div className="op-edit-prev sc">
          <b>{final.length} telas</b>
          {final.map((p, i) => (
            <div key={i} className="op-tile small">
              {!isBible && (
                <div className="op-tile-h">
                  <select value={p.tag} onChange={(e) => setTags({ ...tags, [i]: e.target.value })} className="op-tag-sel" style={{ background: partColor(p.tag) }}>
                    {[...new Set([p.tag, ...TAG_OPTIONS])].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <span className="op-sp" />
                  <span className="op-num">{i + 1}</span>
                </div>
              )}
              <div className="op-tile-t">{p.text}</div>
            </div>
          ))}
        </div>
      </div>
      {err && <p className="op-err">{err}</p>}
      <div className="op-row between">
        {song.id ? <button type="button" className="op-btn danger" onClick={del}>Apagar</button> : <span />}
        <button type="button" className="op-btn lime" disabled={!title.trim() || !final.length} onClick={save}>Salvar</button>
      </div>
    </Modal>
  );
}

