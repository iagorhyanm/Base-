import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BellOff, Check, KeyRound, MessageCircle, Plus, Search, Smartphone, Trash2 } from "lucide-react";
// @ts-expect-error módulo JS compartilhado com o servidor
import { PERMS } from "../../../shared/core.js";
import { callServer, useAppState, useCan } from "../../data/store";
import { BackButton } from "../../components/BackButton";
import { Avatar } from "../../components/Avatar";
import { Modal } from "../../components/Modal";
import { attempt, toast } from "../../components/Toast";
import { initials, timeAgo } from "../../utils";

type Member = {
  id: string; name: string; email: string; phone: string; city: string; bairro: string; religion: string; pg: string;
  avatarColor: string; avatarUrl?: string; tags: string[]; push: boolean; installed: boolean; created: number; lastSeen: number;
};
type Tag = { id: string; key: string | null; name: string; color: string; perms: string[]; system: boolean };

const PERM_LABELS = PERMS as Record<string, string>;
const TAG_COLORS = ["#C6F432", "#5BC0EB", "#FF7A59", "#B69CFF", "#FFD23F", "#9FD4B0", "#F5F0E6"];
const fmtPhone = (p: string) => (p.length === 11 ? `(${p.slice(0, 2)}) ${p.slice(2, 7)}-${p.slice(7)}` : p.length === 10 ? `(${p.slice(0, 2)}) ${p.slice(2, 6)}-${p.slice(6)}` : p);

/** Tela da Direção: membros, tags e permissões, notificações e limpeza. */
export default function Direcao() {
  const perms = useAppState().user.perms;
  const abas = [
    (perms.includes("membros") || perms.includes("tags")) && { k: "membros", l: "Membros" },
    perms.includes("tags") && { k: "tags", l: "Tags" },
    perms.includes("notificar") && { k: "notificar", l: "Notificar" },
    perms.includes("limpeza") && { k: "limpeza", l: "Limpeza" },
  ].filter(Boolean) as { k: string; l: string }[];
  const pedida = new URLSearchParams(location.search).get("aba");
  const [aba, setAba] = useState(abas.find((a) => a && a.k === pedida)?.k ?? abas[0]?.k ?? "");
  const [tags, setTags] = useState<Tag[]>([]);
  const loadTags = useCallback(() => callServer<Tag[]>("tagsList").then(setTags).catch(() => undefined), []);
  useEffect(() => {
    loadTags();
  }, [loadTags]);

  if (!abas.length) {
    return (
      <main className="page px">
        <header className="topbar" style={{ padding: "20px 0" }}><BackButton /></header>
        <p className="muted">Esta área é da Direção da Base.</p>
      </main>
    );
  }

  return (
    <main className="page" style={{ maxWidth: 900, margin: "0 auto" }}>
      <header className="topbar" style={{ paddingBottom: 8 }}>
        <BackButton fallback="/perfil" />
        <h1 className="title-l grow">Direção</h1>
      </header>
      <div role="tablist" aria-label="Áreas da Direção" className="row px" style={{ gap: 8, overflowX: "auto", paddingBottom: 14 }}>
        {abas.map((a) => (
          <button key={a.k} type="button" role="tab" aria-selected={aba === a.k} className="chip" aria-pressed={aba === a.k} onClick={() => setAba(a.k)}>
            {a.l}
          </button>
        ))}
      </div>
      <div className="px" role="tabpanel">
        {aba === "membros" && <Membros tags={tags} />}
        {aba === "tags" && <Tags tags={tags} reload={loadTags} />}
        {aba === "notificar" && <Notificar tags={tags} />}
        {aba === "limpeza" && <Limpeza />}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- membros

function Membros({ tags }: { tags: Tag[] }) {
  const podeTags = useCan("tags");
  const isDir = useCan("limpeza");
  const [list, setList] = useState<Member[] | null>(null);
  const [q, setQ] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [open, setOpen] = useState<Member | null>(null);
  const load = useCallback(() => callServer<Member[]>("members").then(setList).catch(() => setList([])), []);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (list ?? []).filter(
      (m) => (!tagFilter || m.tags.includes(tagFilter)) && (!t || `${m.name} ${m.email} ${m.phone} ${m.city} ${m.bairro} ${m.pg}`.toLowerCase().includes(t)),
    );
  }, [list, q, tagFilter]);
  const all = list ?? [];
  const tagById = new Map(tags.map((t) => [t.id, t]));

  return (
    <div className="stack">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
        <Stat v={all.length} l="membros" c="var(--lime)" />
        <Stat v={all.filter((m) => m.religion === "adventista").length} l="adventistas" />
        <Stat v={all.filter((m) => m.religion === "visita").length} l="visitas" c="var(--sand)" />
        <Stat v={all.filter((m) => m.push).length} l="com notificações" c="var(--green)" />
        <Stat v={all.filter((m) => m.installed).length} l="com o app instalado" c="#5BC0EB" />
      </div>
      <label className="row" style={{ gap: 8, padding: "0 14px", borderRadius: 16, background: "var(--surface)", border: "1.5px solid var(--line)" }}>
        <Search size={18} color="var(--text-2)" aria-hidden="true" />
        <span className="sr-only">Buscar membro</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, telefone, cidade, bairro..." style={{ flex: 1, height: 46, background: "transparent", border: 0, color: "var(--text)", fontSize: 16 }} />
      </label>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }} role="group" aria-label="Filtrar por tag">
        <button type="button" className="chip" aria-pressed={!tagFilter} onClick={() => setTagFilter("")}>Todos</button>
        {tags.map((t) => (
          <button key={t.id} type="button" className="chip" aria-pressed={tagFilter === t.id} onClick={() => setTagFilter(t.id)}>{t.name}</button>
        ))}
      </div>
      {list === null && <p className="muted">Carregando...</p>}
      {list && filtered.length === 0 && <p className="muted">Ninguém por aqui.</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {filtered.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => setOpen(m)} className="card sm row" style={{ width: "100%", gap: 12, border: 0, textAlign: "left", color: "var(--text)" }}>
              <Avatar ini={initials(m.name)} color={m.avatarColor} image={m.avatarUrl} size={44} />
              <span className="grow">
                <span style={{ display: "block", fontWeight: 800 }}>{m.name}</span>
                <span className="small muted" style={{ display: "block" }}>
                  {[m.bairro, m.city].filter(Boolean).join(", ")} · {m.religion === "adventista" ? "Adventista" : "Visita"}
                </span>
                <span className="row" style={{ gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                  {m.tags.map((id) => tagById.get(id)).filter(Boolean).map((t) => (
                    <span key={t!.id} className="tag" style={{ background: t!.color, color: "var(--on-lime)" }}>{t!.name}</span>
                  ))}
                </span>
              </span>
              <span className="stack" style={{ gap: 4, alignItems: "flex-end" }} aria-label={`${m.push ? "Notificações ativas" : "Sem notificações"}, ${m.installed ? "app instalado" : "app não instalado"}`}>
                {m.push ? <Bell size={16} color="var(--green)" aria-hidden="true" /> : <BellOff size={16} color="var(--text-2)" aria-hidden="true" />}
                <Smartphone size={16} color={m.installed ? "#5BC0EB" : "var(--line)"} aria-hidden="true" />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <MembroModal
          m={open}
          tags={tags}
          podeTags={podeTags}
          isDir={isDir}
          onClose={() => setOpen(null)}
          onSaved={async () => {
            await load();
          }}
        />
      )}
    </div>
  );
}

function MembroModal({ m, tags, podeTags, isDir, onClose, onSaved }: { m: Member; tags: Tag[]; podeTags: boolean; isDir: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const [sel, setSel] = useState(new Set(m.tags));
  const [busy, setBusy] = useState(false);
  const [novaSenha, setNovaSenha] = useState("");
  const me = useAppState().user;
  const wa = m.phone ? `https://wa.me/55${m.phone}` : "";
  return (
    <Modal title={m.name} onClose={onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 14px", fontSize: 14 }}>
          <dt className="muted">E-mail</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{m.email}</dd>
          <dt className="muted">Telefone</dt><dd style={{ margin: 0 }}>{fmtPhone(m.phone)}</dd>
          <dt className="muted">Cidade</dt><dd style={{ margin: 0 }}>{m.city}</dd>
          <dt className="muted">Bairro</dt><dd style={{ margin: 0 }}>{m.bairro}</dd>
          <dt className="muted">Igreja</dt><dd style={{ margin: 0 }}>{m.religion === "adventista" ? "Adventista" : "Visita (não adventista)"}</dd>
          <dt className="muted">PG</dt><dd style={{ margin: 0 }}>{m.pg || "—"}</dd>
          <dt className="muted">Notificações</dt><dd style={{ margin: 0 }}>{m.push ? "Ativas" : "Não ativou"}</dd>
          <dt className="muted">App</dt><dd style={{ margin: 0 }}>{m.installed ? "Instalado" : "Ainda não instalou"}</dd>
          <dt className="muted">Entrou</dt><dd style={{ margin: 0 }}>{new Date(m.created).toLocaleDateString("pt-BR")}</dd>
          <dt className="muted">Último acesso</dt><dd style={{ margin: 0 }}>{timeAgo(m.lastSeen)}</dd>
        </dl>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" className="pill outline sm" style={{ alignSelf: "flex-start" }}>
            <MessageCircle size={16} aria-hidden="true" /> Chamar no WhatsApp
          </a>
        )}
        {podeTags && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Tags</legend>
            <div className="stack" style={{ gap: 6 }}>
              {tags.map((t) => {
                const locked = t.key === "diretoria" && !isDir;
                return (
                  <label key={t.id} className="row" style={{ gap: 10, minHeight: 44, cursor: locked ? "default" : "pointer", opacity: locked ? 0.6 : 1 }}>
                    <input
                      type="checkbox"
                      checked={sel.has(t.id)}
                      disabled={locked || (t.key === "diretoria" && m.id === me.id)}
                      onChange={() => {
                        const n = new Set(sel);
                        if (n.has(t.id)) n.delete(t.id);
                        else n.add(t.id);
                        setSel(n);
                      }}
                      style={{ width: 22, height: 22, accentColor: t.color }}
                    />
                    <span className="tag" style={{ background: t.color, color: "var(--on-lime)" }}>{t.name}</span>
                    <span className="small muted grow">{t.perms.filter((p) => p !== "limpeza").map((p) => PERM_LABELS[p]?.split(" (")[0]).filter(Boolean).join(" · ") || "Sem acessos extras"}</span>
                  </label>
                );
              })}
            </div>
            <button
              type="button"
              className="cta"
              style={{ marginTop: 12 }}
              disabled={busy}
              onClick={() => {
                setBusy(true);
                attempt(async () => {
                  await callServer("setMemberTags", { accountId: m.id, tags: [...sel] });
                  await onSaved();
                  onClose();
                }, "Tags salvas. Os acessos valem na hora.").finally(() => setBusy(false));
              }}
            >
              Salvar tags
            </button>
          </fieldset>
        )}
        {isDir && (
          <div className="card outline stack" style={{ gap: 8 }}>
            <b style={{ fontSize: 14 }}>Esqueceu a senha?</b>
            {novaSenha ? (
              <p style={{ margin: 0, fontSize: 14 }} role="status">
                Senha nova: <b style={{ fontSize: 18, letterSpacing: 1 }}>{novaSenha}</b>. Passe para {m.name.split(" ")[0]} (ela pode trocar depois entrando de novo).
              </p>
            ) : (
              <button
                type="button"
                className="pill outline sm"
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  if (!confirm(`Gerar uma senha nova para ${m.name}? A senha antiga para de funcionar.`)) return;
                  attempt(async () => setNovaSenha((await callServer<{ password: string }>("resetPassword", { accountId: m.id })).password));
                }}
              >
                <KeyRound size={16} aria-hidden="true" /> Gerar senha nova
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function Stat({ v, l, c }: { v: number; l: string; c?: string }) {
  return (
    <div className="card sm" style={{ textAlign: "center", padding: "12px 8px" }}>
      <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26, color: c }}>{v}</div>
      <div className="muted" style={{ fontSize: 11 }}>{l}</div>
    </div>
  );
}

// ---------------------------------------------------------------- tags e permissões

function Tags({ tags, reload }: { tags: Tag[]; reload: () => Promise<unknown> }) {
  const [edit, setEdit] = useState<Partial<Tag> | null>(null);
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
        Cada tag dá acessos. Quem tem a tag ganha na hora tudo o que ela permite. Uma pessoa pode ter várias tags.
      </p>
      {tags.map((t) => (
        <article key={t.id} className="card stack" style={{ gap: 8 }}>
          <div className="row">
            <span className="tag" style={{ background: t.color, color: "var(--on-lime)", fontSize: 13 }}>{t.name}</span>
            <span className="grow" />
            {t.key !== "diretoria" && <button type="button" className="pill outline sm" onClick={() => setEdit(t)}>Editar</button>}
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-3)", lineHeight: 1.6 }}>
            {t.key === "diretoria" ? <li>Tudo, inclusive limpar dados de teste e gerar senhas</li> : t.perms.length ? t.perms.map((p) => <li key={p}>{PERM_LABELS[p]}</li>) : <li>Sem acessos extras (só identifica a pessoa)</li>}
          </ul>
        </article>
      ))}
      <button type="button" className="pill lime" style={{ alignSelf: "flex-start" }} onClick={() => setEdit({ name: "", color: TAG_COLORS[3], perms: [] })}>
        <Plus size={16} aria-hidden="true" /> Nova tag
      </button>
      {edit && <TagModal tag={edit} onClose={() => setEdit(null)} onSaved={reload} />}
    </div>
  );
}

function TagModal({ tag, onClose, onSaved }: { tag: Partial<Tag>; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [name, setName] = useState(tag.name ?? "");
  const [color, setColor] = useState(tag.color ?? TAG_COLORS[0]);
  const [perms, setPerms] = useState(new Set(tag.perms ?? []));
  return (
    <Modal title={tag.id ? `Editar tag ${tag.name}` : "Nova tag"} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          attempt(async () => {
            await callServer("tagSave", { id: tag.id, name, color, perms: [...perms] });
            await onSaved();
            onClose();
          }, "Tag salva");
        }}
      >
        <div>
          <label htmlFor="tag-nome" className="label">Nome</label>
          <input id="tag-nome" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Ex.: Louvor, Recepção, Líder de PG" required />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Cor</legend>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {TAG_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} style={{ width: 40, height: 40, borderRadius: 20, background: c, border: color === c ? "3px solid var(--text)" : "3px solid transparent" }} />
            ))}
          </div>
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">O que quem tem essa tag pode fazer</legend>
          <div className="stack" style={{ gap: 4 }}>
            {Object.entries(PERM_LABELS).map(([k, l]) => (
              <label key={k} className="row" style={{ gap: 10, minHeight: 44, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={perms.has(k)}
                  onChange={() => {
                    const n = new Set(perms);
                    if (n.has(k)) n.delete(k);
                    else n.add(k);
                    setPerms(n);
                  }}
                  style={{ width: 22, height: 22, accentColor: "var(--lime)" }}
                />
                <span style={{ fontSize: 14 }}>{l}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="cta">Salvar tag</button>
        {tag.id && !tag.system && (
          <button
            type="button"
            className="pill outline"
            onClick={() => {
              if (!confirm(`Apagar a tag ${tag.name}? Quem tem essa tag perde os acessos dela.`)) return;
              attempt(async () => {
                await callServer("tagDelete", { id: tag.id });
                await onSaved();
                onClose();
              }, "Tag apagada");
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Apagar tag
          </button>
        )}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- notificações

function Notificar({ tags }: { tags: Tag[] }) {
  const [title, setTitle] = useState("Base Jovem");
  const [text, setText] = useState("");
  const [tagId, setTagId] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return toast("Escreva a mensagem.");
        setBusy(true);
        attempt(async () => {
          const r = await callServer<{ sent: string | number }>("broadcast", { title, text, tagId: tagId || undefined });
          toast(r.sent === "todos" ? "Notificação enviada para toda a Base" : `Notificação enviada para ${r.sent} pessoas`);
          setText("");
        }).finally(() => setBusy(false));
      }}
    >
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>A mensagem chega como notificação no celular de quem ativou as notificações e aparece no sininho do app.</p>
      <div>
        <label htmlFor="n-titulo" className="label">Título</label>
        <input id="n-titulo" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
      </div>
      <div>
        <label htmlFor="n-texto" className="label">Mensagem</label>
        <textarea id="n-texto" className="field" rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Ex.: Amanhã tem Escola Sabatina às 9h. Te esperamos!" />
      </div>
      <div>
        <label htmlFor="n-para" className="label">Para quem</label>
        <select id="n-para" className="field" value={tagId} onChange={(e) => setTagId(e.target.value)}>
          <option value="">Toda a Base</option>
          {tags.map((t) => <option key={t.id} value={t.id}>Só quem tem a tag {t.name}</option>)}
        </select>
      </div>
      <button type="submit" className="cta" disabled={busy}>{busy ? "Enviando..." : "Enviar notificação"}</button>
    </form>
  );
}

// ---------------------------------------------------------------- limpeza

const CATEGORIAS: { k: string; l: string; d: string }[] = [
  { k: "posts", l: "Feed", d: "Todos os posts, améns, comentários, votos e salvos" },
  { k: "stories", l: "Stories", d: "Os stories do topo do feed e o story de cada pessoa" },
  { k: "agenda", l: "Agenda", d: "Todos os eventos (a Classe de sábado fica)" },
  { k: "oracao", l: "Mural de oração", d: "Pedidos de oração e quem orou" },
  { k: "grupos", l: "Grupos e PGs", d: "Grupos de conversa, mensagens e os PGs de exemplo antigos" },
  { k: "aoVivo", l: "Momentos ao vivo", d: "Enquetes, quizzes, perguntas, avisos e envelopes de oração" },
  { k: "root", l: "Base Root", d: "Quizzes, jogos, jogadores e respostas" },
  { k: "checkin", l: "Check-ins", d: "QR Codes de check-in e quem fez check-in" },
  { k: "pontos", l: "Pontos", d: "O livro de pontos de todo mundo (zera os rankings)" },
  { k: "telao", l: "Telão e apresentações", d: "Salas pareadas e apresentações de slides" },
  { k: "licao", l: "Respostas da lição", d: "O que cada um respondeu no estudo do dia" },
  { k: "notificacoes", l: "Notificações", d: "A lista do sininho de todo mundo" },
  { k: "contasTeste", l: "Contas de teste antigas", d: "Aparelhos da versão de teste, sem e-mail" },
];

function Limpeza() {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [challenge, setChallenge] = useState<{ id: string; word: string } | null>(null);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Record<string, number> | null>(null);

  return (
    <div className="stack">
      <div className="card" style={{ border: "1.5px solid var(--live)" }}>
        <b>Atenção: apagar não tem volta.</b>
        <p className="small" style={{ margin: "6px 0 0", lineHeight: 1.5 }}>Escolha o que apagar. Para confirmar, você vai digitar uma palavra que aparece na tela.</p>
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label">O que apagar</legend>
        <div className="stack" style={{ gap: 6 }}>
          {CATEGORIAS.map((c) => (
            <label key={c.k} className="card sm row" style={{ gap: 12, cursor: "pointer", border: sel.has(c.k) ? "1.5px solid var(--live)" : "1.5px solid transparent" }}>
              <input
                type="checkbox"
                checked={sel.has(c.k)}
                onChange={() => {
                  const n = new Set(sel);
                  if (n.has(c.k)) n.delete(c.k);
                  else n.add(c.k);
                  setSel(n);
                  setChallenge(null);
                  setWord("");
                }}
                style={{ width: 22, height: 22, accentColor: "var(--live)" }}
              />
              <span className="grow">
                <span style={{ display: "block", fontWeight: 700 }}>{c.l}</span>
                <span className="small muted">{c.d}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className="pill outline" style={{ alignSelf: "flex-start" }} onClick={() => setSel(sel.size === CATEGORIAS.length ? new Set() : new Set(CATEGORIAS.map((c) => c.k)))}>
        {sel.size === CATEGORIAS.length ? "Desmarcar tudo" : "Marcar tudo"}
      </button>

      {!challenge ? (
        <button type="button" className="cta" disabled={!sel.size} style={{ opacity: sel.size ? 1 : 0.5 }} onClick={() => attempt(async () => setChallenge(await callServer("cleanupChallenge")))}>
          Continuar
        </button>
      ) : (
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            attempt(async () => {
              const r = await callServer<Record<string, number>>("cleanupRun", { challengeId: challenge.id, word, categories: [...sel] });
              setDone(r);
              setChallenge(null);
              setWord("");
              setSel(new Set());
            }, "Dados apagados").finally(() => setBusy(false));
          }}
        >
          <label htmlFor="palavra-limpeza" style={{ fontSize: 15, lineHeight: 1.5 }}>
            Para apagar, escreva a palavra <b style={{ fontSize: 20, letterSpacing: 2, color: "var(--lime)" }}>{challenge.word}</b>
          </label>
          <input id="palavra-limpeza" className="field" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" />
          <button type="submit" className="cta danger" disabled={busy || word.trim().toUpperCase() !== challenge.word}>
            <Trash2 size={18} aria-hidden="true" /> Apagar {sel.size} {sel.size === 1 ? "item" : "itens"} agora
          </button>
        </form>
      )}
      {done && (
        <div className="card stack" role="status" style={{ gap: 4 }}>
          <b className="row" style={{ gap: 6 }}><Check size={18} color="var(--lime)" aria-hidden="true" /> Limpeza feita</b>
          {Object.entries(done).map(([k, n]) => (
            <span key={k} className="small">{CATEGORIAS.find((c) => c.k === k)?.l}: {n} {n === 1 ? "registro" : "registros"}</span>
          ))}
        </div>
      )}
    </div>
  );
}
