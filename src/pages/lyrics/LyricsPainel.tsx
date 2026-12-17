import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpen, Calendar, GripVertical, ListMusic, Monitor, Music, Plus, Presentation, Trash2, Trophy } from "lucide-react";
// @ts-expect-error módulo JS compartilhado
import { splitLyrics, joinLyrics, partColor } from "../../../shared/lyrics.js";
import { BackButton } from "../../components/BackButton";
import { callServer, onTopics } from "../../data/store";
import { toast } from "../../components/Toast";
import type { Order, OrderItem, Song } from "./types";
import "./lyrics-painel.css";

/**
 * BASE LYRICS pelo celular (liderança com a tag telao).
 * Montar a ordem do sábado, cadastrar letras, ir para quizzes e slides e
 * controlar o telão ao vivo. O programa do notebook baixa tudo sozinho.
 */

const newId = () => {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 15 }, () => a[Math.floor(Math.random() * a.length)]).join("");
};
const nextSaturday = () => {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
};
const fmtDate = (d: string) => {
  const dt = new Date(`${d}T12:00:00`);
  return `${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][dt.getDay()]}, ${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}`;
};

function useLoad<T>(op: string, topics: string[]) {
  const [data, setData] = useState<T | null>(null);
  const load = useCallback(() => callServer<T>(op).then(setData).catch((e) => toast(e.message)), [op]);
  useEffect(() => {
    load();
    return onTopics((t) => {
      if (t.includes("*") || topics.some((x) => t.includes(x))) load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  return [data, load] as const;
}

function Head({ title, back = "/lyrics" }: { title: string; back?: string }) {
  return (
    <header className="row" style={{ gap: 8, paddingTop: 12 }}>
      <BackButton fallback={back} />
      <h1 className="title-l" style={{ margin: 0, fontSize: 24 }}>{title}</h1>
    </header>
  );
}

// ---------------------------------------------------------------- início

export function LyricsInicio() {
  const [rooms] = useLoad<{ id: string; code: string; name: string; online: boolean }[]>("lyricsRooms", ["screens"]);
  const on = (rooms ?? []).filter((r) => r.online);
  return (
    <main className="px stack lp">
      <Head title="Base Lyrics" back="/perfil" />
      <p className="muted" style={{ margin: 0 }}>Projeção da Base: letras, slides, Base Root e envelope. O programa do notebook baixa tudo o que você montar aqui.</p>
      <section className="blk lime lp-live">
        <small className="lp-k">AO VIVO</small>
        {on.length ? (
          on.map((r) => (
            <Link key={r.id} to={`/r/${r.code}`} className="lp-room">
              <Monitor size={20} />
              <span><b>{r.name}</b><small>Sala {r.code} · programa ligado</small></span>
            </Link>
          ))
        ) : (
          <p style={{ margin: 0 }}>Nenhum notebook ligado agora. Abra o Base Lyrics no notebook da igreja.</p>
        )}
      </section>
      <div className="grid2">
        <Link to="/lyrics/sabado" className="lp-tile sky"><Calendar size={22} /><b>Montar o sábado</b><small>Ordem do culto</small></Link>
        <Link to="/lyrics/letras" className="lp-tile cream"><Music size={22} /><b>Letras</b><small>Músicas e passagens</small></Link>
        <Link to="/root" className="lp-tile violet"><Trophy size={22} /><b>Quizzes</b><small>Base Root</small></Link>
        <Link to="/slides" className="lp-tile coral"><Presentation size={22} /><b>Slides</b><small>PDF do Canva ou PowerPoint</small></Link>
      </div>
      <Link to="/lyrics/ao-vivo" className="lp-room lp-web">
        <Monitor size={20} />
        <span><b>Projetar pelo navegador</b><small>No computador, sem instalar nada. Precisa de internet.</small></span>
      </Link>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        Programa para o notebook (Windows e Mac, funciona sem internet): <a href="https://github.com/iagorhyanm/base-/releases/latest" target="_blank" rel="noreferrer">baixar o Base Lyrics</a>.
      </p>
    </main>
  );
}

// ---------------------------------------------------------------- letras

export function LyricsLetras() {
  const [songs] = useLoad<Song[]>("songs", ["songs"]);
  const [q, setQ] = useState("");
  const list = (songs ?? []).filter((s) => !q || s.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <main className="px stack lp">
      <Head title="Letras" />
      <div className="row" style={{ gap: 8 }}>
        <input className="field" style={{ flex: 1, minWidth: 0 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar" />
        <Link to="/lyrics/letras/nova" className="pill lime"><Plus size={18} /> Nova</Link>
      </div>
      {!songs ? (
        <p className="muted">Carregando...</p>
      ) : list.length ? (
        list.map((s) => (
          <Link key={s.id} to={`/lyrics/letras/${s.id}`} className="lp-row">
            <span className="lp-badge" style={{ background: s.type === "biblia" ? "var(--sun)" : "var(--lime)" }}>{s.type === "biblia" ? <BookOpen size={16} /> : s.key || "♪"}</span>
            <span className="lp-row-t"><b>{s.title}</b><small>{s.type === "biblia" ? "Bíblia" : s.author || "Música"} · {s.parts.length} telas</small></span>
          </Link>
        ))
      ) : (
        <p className="muted">Nenhuma letra ainda.</p>
      )}
    </main>
  );
}

const TAGS = ["VERSO 1", "VERSO 2", "VERSO 3", "REFRÃO", "PONTE", "FINAL"];

export function LyricsLetra() {
  const { id } = useParams();
  const nav = useNavigate();
  const isNew = id === "nova";
  const [type, setType] = useState<"musica" | "biblia">("musica");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [key, setKey] = useState("");
  const [text, setText] = useState("");
  const [tags, setTags] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isNew) return;
    callServer<Song[]>("songs").then((all) => {
      const s = all.find((x) => x.id === id);
      if (!s) return toast("Letra não encontrada.");
      setType(s.type);
      setTitle(s.title);
      setAuthor(s.author);
      setKey(s.key);
      setText(joinLyrics(s.parts));
    });
  }, [id, isNew]);
  const parts: { tag: string; text: string }[] = useMemo(() => splitLyrics(text), [text]);
  const final = parts.map((p, i) => ({ ...p, tag: type === "biblia" ? tags[i] ?? "" : tags[i] ?? p.tag }));
  const save = async () => {
    setBusy(true);
    try {
      await callServer("songSave", { id: isNew ? undefined : id, type, title, author, key, parts: final });
      toast("Salvo. O notebook baixa sozinho.");
      nav("/lyrics/letras");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!confirm(`Apagar "${title}"?`)) return;
    await callServer("songDelete", { id });
    nav("/lyrics/letras");
  };
  return (
    <main className="px stack lp">
      <Head title={isNew ? "Nova letra" : "Editar letra"} back="/lyrics/letras" />
      <div className="lp-seg" role="radiogroup" aria-label="Tipo">
        {(["musica", "biblia"] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? "on" : ""} onClick={() => setType(t)}>
            {t === "musica" ? "Música" : "Bíblia"}
          </button>
        ))}
      </div>
      <input className="field" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={type === "biblia" ? "Referência (ex.: Salmos 23:1-4)" : "Nome da música"} />
      {type === "musica" && (
        <div className="row" style={{ gap: 8 }}>
          <input className="field" style={{ flex: 1, minWidth: 0 }} value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} placeholder="Autor" />
          <input className="field" style={{ width: 90 }} value={key} maxLength={8} onChange={(e) => setKey(e.target.value)} placeholder="Tom" />
        </div>
      )}
      <textarea className="field" rows={10} value={text} onChange={(e) => { setText(e.target.value); setTags({}); }} placeholder={type === "biblia" ? "Cole o texto. Uma linha em branco separa as telas. Use uma versão de domínio público ou com licença." : "Cole a letra. Uma linha em branco separa as telas."} />
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>{final.length} telas. As letras cadastradas são responsabilidade da igreja.</p>
      <div className="stack" style={{ gap: 8 }}>
        {final.map((p, i) => (
          <div key={i} className="lp-screen">
            {type === "musica" && (
              <select value={p.tag} onChange={(e) => setTags({ ...tags, [i]: e.target.value })} style={{ background: partColor(p.tag) }} aria-label={`Parte da tela ${i + 1}`}>
                {[...new Set([p.tag, ...TAGS])].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            )}
            <span>{p.text}</span>
          </div>
        ))}
      </div>
      <button type="button" className="cta" disabled={busy || !title.trim() || !final.length} onClick={save}>Salvar</button>
      {!isNew && <button type="button" className="pill outline" onClick={del}><Trash2 size={16} /> Apagar</button>}
    </main>
  );
}

// ---------------------------------------------------------------- ordem do sábado

export function LyricsSabados() {
  const [orders] = useLoad<Order[]>("lyricsOrders", ["lyrics_orders"]);
  const today = new Date().toISOString().slice(0, 10);
  const next = (orders ?? []).filter((o) => o.date >= today);
  return (
    <main className="px stack lp">
      <Head title="Montar o sábado" />
      <Link to="/lyrics/sabado/novo" className="cta" style={{ textDecoration: "none", textAlign: "center" }}>Nova ordem</Link>
      {!orders ? (
        <p className="muted">Carregando...</p>
      ) : next.length ? (
        next.map((o) => (
          <Link key={o.id} to={`/lyrics/sabado/${o.id}`} className="lp-row">
            <span className="lp-badge" style={{ background: "var(--sky)" }}><ListMusic size={16} /></span>
            <span className="lp-row-t"><b>{o.title} · {fmtDate(o.date)}</b><small>{o.items.length} itens{o.byName ? ` · por ${o.byName}` : ""}</small></span>
          </Link>
        ))
      ) : (
        <p className="muted">Nenhuma ordem para os próximos dias.</p>
      )}
    </main>
  );
}

const KINDS: { kind: OrderItem["kind"]; label: string; color: string }[] = [
  { kind: "musica", label: "Música", color: "var(--lime)" },
  { kind: "biblia", label: "Bíblia", color: "var(--sun)" },
  { kind: "slides", label: "Slides", color: "var(--coral)" },
  { kind: "root", label: "Base Root", color: "var(--violet)" },
  { kind: "envelope", label: "Envelope", color: "var(--sky)" },
  { kind: "enquete", label: "Enquete", color: "var(--sky)" },
  { kind: "aviso", label: "Aviso", color: "var(--cream)" },
];
const colorOf = (k: OrderItem["kind"]) => KINDS.find((x) => x.kind === k)?.color ?? "var(--cream)";

type Refs = { songs: Song[]; decks: { id: string; title: string }[]; quizzes: { id: string; title: string }[] };

export function LyricsSabado() {
  const { id } = useParams();
  const nav = useNavigate();
  const isNew = id === "novo";
  const [order, setOrder] = useState<Order>({ id: newId(), date: nextSaturday(), title: "Classe", items: [] });
  const [refs, setRefs] = useState<Refs>({ songs: [], decks: [], quizzes: [] });
  const [adding, setAdding] = useState<OrderItem["kind"] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isNew) callServer<Order[]>("lyricsOrders").then((all) => { const o = all.find((x) => x.id === id); if (o) setOrder(o); });
    Promise.all([
      callServer<Song[]>("songs"),
      callServer<{ id: string; title: string }[]>("presentations"),
      callServer<{ id: string; data: { title: string } }[]>("list", { col: "root_quizzes", order: "desc", limit: 100 }),
    ]).then(([songs, decks, quizzes]) => setRefs({ songs, decks: decks.map((d) => ({ id: d.id, title: d.title })), quizzes: quizzes.map((q) => ({ id: q.id, title: q.data.title || "Quiz sem nome" })) })).catch((e) => toast(e.message));
  }, [id, isNew]);

  const setItems = (items: OrderItem[]) => setOrder((o) => ({ ...o, items }));
  const add = (it: Omit<OrderItem, "id" | "text"> & { text?: string }) => {
    setItems([...order.items, { id: newId().slice(0, 10), text: "", ...it }]);
    setAdding(null);
  };
  const save = async () => {
    setBusy(true);
    try {
      await callServer("lyricsOrderSave", { ...order });
      toast("Ordem salva. O notebook atualiza sozinho.");
      nav("/lyrics/sabado");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!confirm("Apagar esta ordem?")) return;
    await callServer("lyricsOrderDelete", { id: order.id });
    nav("/lyrics/sabado");
  };

  return (
    <main className="px stack lp">
      <Head title={isNew ? "Nova ordem" : "Ordem do sábado"} back="/lyrics/sabado" />
      <div className="row" style={{ gap: 8 }}>
        <input className="field" style={{ flex: 1, minWidth: 0 }} value={order.title} maxLength={60} onChange={(e) => setOrder({ ...order, title: e.target.value })} aria-label="Nome do encontro" />
        <input className="field" type="date" style={{ width: 160 }} value={order.date} onChange={(e) => setOrder({ ...order, date: e.target.value })} aria-label="Data" />
      </div>
      <DragList items={order.items} onChange={setItems} />
      {adding ? (
        <AddItem kind={adding} refs={refs} onAdd={add} onCancel={() => setAdding(null)} />
      ) : (
        <div className="lp-kinds">
          {KINDS.map((k) => (
            <button key={k.kind} type="button" className="lp-kind" onClick={() => setAdding(k.kind)}>
              <span style={{ background: k.color }} /> {k.label}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="cta" disabled={busy || !order.title.trim()} onClick={save}>Salvar ordem</button>
      {!isNew && <button type="button" className="pill outline" onClick={del}><Trash2 size={16} /> Apagar ordem</button>}
    </main>
  );
}

function AddItem({ kind, refs, onAdd, onCancel }: { kind: OrderItem["kind"]; refs: Refs; onAdd: (it: Omit<OrderItem, "id" | "text"> & { text?: string }) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const label = KINDS.find((k) => k.kind === kind)!.label;
  const options =
    kind === "musica" ? refs.songs.filter((s) => s.type !== "biblia") : kind === "biblia" ? refs.songs.filter((s) => s.type === "biblia") : kind === "slides" ? refs.decks : kind === "root" ? refs.quizzes : null;
  return (
    <section className="lp-card stack" style={{ gap: 8 }}>
      <b>Adicionar: {label}</b>
      {options ? (
        options.length ? (
          options.map((o) => (
            <button key={o.id} type="button" className="lp-row" onClick={() => onAdd({ kind, title: o.title, refId: o.id })}>
              <span className="lp-badge" style={{ background: colorOf(kind) }} />
              <span className="lp-row-t"><b>{o.title}</b></span>
            </button>
          ))
        ) : (
          <p className="muted" style={{ margin: 0 }}>Nada cadastrado ainda.</p>
        )
      ) : (
        <>
          <input className="field" value={text} maxLength={kind === "aviso" ? 200 : 80} onChange={(e) => setText(e.target.value)} placeholder={kind === "aviso" ? "Texto do aviso" : kind === "envelope" ? "Envelope de oração" : "Pergunta da enquete"} />
          <button type="button" className="pill lime" onClick={() => onAdd({ kind, title: kind === "aviso" ? "Aviso" : text.trim() || label, refId: "", text: kind === "aviso" ? text.trim() : "" })}>Adicionar</button>
        </>
      )}
      <button type="button" className="pill outline" onClick={onCancel}>Cancelar</button>
    </section>
  );
}

/** Lista que reordena arrastando pela alça (funciona com o dedo). */
function DragList({ items, onChange }: { items: OrderItem[]; onChange: (items: OrderItem[]) => void }) {
  const box = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null);
  const start = useRef(0);
  const onDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = e.clientY;
    setDrag({ from: i, to: i, dy: 0 });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag || !box.current) return;
    const rows = [...box.current.children] as HTMLElement[];
    let to = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (e.clientY > r.top + r.height / 2) to = i;
    }
    if (e.clientY < rows[0].getBoundingClientRect().top + rows[0].getBoundingClientRect().height / 2) to = 0;
    setDrag({ ...drag, to, dy: e.clientY - start.current });
  };
  const onUp = () => {
    if (!drag) return;
    if (drag.to !== drag.from) {
      const next = [...items];
      const [it] = next.splice(drag.from, 1);
      next.splice(drag.to, 0, it);
      onChange(next);
    }
    setDrag(null);
  };
  if (!items.length) return <p className="muted" style={{ margin: 0 }}>Adicione os itens do culto abaixo, na ordem.</p>;
  return (
    <ol className="lp-order" ref={box}>
      {items.map((it, i) => (
        <li key={it.id} className={drag?.from === i ? "dragging" : drag && drag.to === i ? "target" : ""} style={drag?.from === i ? { transform: `translateY(${drag.dy}px)` } : undefined}>
          <button type="button" className="lp-grip" aria-label={`Arrastar ${it.title}`} onPointerDown={onDown(i)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onKeyDown={(e) => {
              const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
              if (!d || i + d < 0 || i + d >= items.length) return;
              e.preventDefault();
              const next = [...items];
              [next[i], next[i + d]] = [next[i + d], next[i]];
              onChange(next);
            }}>
            <GripVertical size={18} />
          </button>
          <span className="lp-n" style={{ background: colorOf(it.kind) }}>{i + 1}</span>
          <span className="lp-row-t"><b>{it.title}</b><small>{KINDS.find((k) => k.kind === it.kind)?.label}{it.text ? ` · ${it.text}` : ""}</small></span>
          <button type="button" className="lp-x" aria-label={`Tirar ${it.title}`} onClick={() => onChange(items.filter((x) => x.id !== it.id))}><Trash2 size={16} /></button>
        </li>
      ))}
    </ol>
  );
}
