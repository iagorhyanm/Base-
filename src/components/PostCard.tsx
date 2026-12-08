import { useState } from "react";
import { Bookmark, Heart, MessageCircle, Send, Trash2 } from "lucide-react";
import type { Post } from "../types";
import { addComment, deletePost, toggleAmem, toggleSaved, useAppState, votePostPoll } from "../data/store";
import { Link } from "react-router-dom";
import { PersonAvatar } from "./Avatar";
import { attempt, toast } from "./Toast";
import { timeAgo } from "../utils";

async function share(post: Post) {
  const url = `${location.origin}/#post-${post.id}`;
  const text = post.caption ? `${post.authorName} na Base: ${post.caption}` : `Post de ${post.authorName} na Base`;
  try {
    if (navigator.share) {
      await navigator.share({ title: "Base 21", text, url });
      return;
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast("Link copiado");
  } catch {
    /* o usuário cancelou */
  }
}

export function PostCard({ post }: { post: Post }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const total = post.poll?.options.reduce((a, o) => a + o.votes, 0) ?? 0;
  const voted = post.poll?.myVote !== undefined;
  const s = useAppState();
  // Quem postou apaga o próprio post; Professor, Coordenador e Diretoria apagam qualquer um.
  const podeApagar = post.authorId === s.user.id || s.user.perms.includes("moderar");
  const [apagando, setApagando] = useState(false);
  const apagar = () => {
    const meu = post.authorId === s.user.id;
    if (!confirm(meu ? "Apagar sua publicação? Não tem volta." : `Apagar a publicação de ${post.authorName}? Não tem volta.`)) return;
    setApagando(true);
    attempt(async () => {
      await deletePost(post.id);
      toast("Publicação apagada");
    }).finally(() => setApagando(false));
  };

  return (
    <article className="post" id={`post-${post.id}`}>
      <div className="row" style={{ padding: "14px 14px 10px" }}>
        <PersonAvatar id={post.authorId} name={post.authorName} color={post.avatarColor} link />
        <div className="grow">
          {post.authorId && post.authorId !== "sistema" ? (
            <Link to={`/pessoa/${post.authorId}`} className="person-link" style={{ fontWeight: 700, fontSize: 15 }}>{post.authorName}</Link>
          ) : (
            <div style={{ fontWeight: 700, fontSize: 15 }}>{post.authorName}</div>
          )}
          <div className="small muted">{post.pg ? `${post.pg} · ` : ""}{timeAgo(post.createdAt)}</div>
        </div>
        <span className="tag">{post.tag}</span>
        {podeApagar && (
          <button type="button" className="icon-btn" aria-label="Apagar publicação" disabled={apagando} onClick={apagar} style={{ marginLeft: 2, width: 44, height: 44, borderRadius: 16 }}>
            <Trash2 size={18} aria-hidden="true" />
          </button>
        )}
      </div>

      {post.image ? (
        <div className="post-media has-img">
          <img src={post.image} alt={`Imagem do post de ${post.authorName}`} />
        </div>
      ) : post.overlay ? (
        <div className="post-media" style={{ background: post.bg }}>
          <span className="overlay-text">{post.overlay}</span>
        </div>
      ) : null}

      {post.poll && (
        <div className="stack" style={{ gap: 8, padding: "4px 14px 0" }}>
          {post.poll.options.map((o, i) => {
            const pct = total ? Math.round((o.votes / total) * 100) : 0;
            return (
              <button
                key={i}
                type="button"
                className={`opt surface${post.poll!.myVote === i ? " mine" : ""}`}
                disabled={voted}
                aria-pressed={post.poll!.myVote === i}
                onClick={() => attempt(() => votePostPoll(post.id, i))}
              >
                <span className="bar" style={{ ["--p" as string]: voted ? pct / 100 : 0 }} />
                <span className="lbl">{o.label}</span>
                {voted && <span className="pct">{pct}%</span>}
              </button>
            );
          })}
          <span className="small muted">{voted ? `${total} votos` : "Toque para votar"}</span>
        </div>
      )}

      {post.caption && <p className="caption">{post.caption}</p>}

      <div className="post-actions">
        <button
          type="button"
          className="act"
          aria-pressed={post.amemByMe}
          aria-label={`Amém, ${post.amem}`}
          onClick={() => attempt(() => toggleAmem(post.id))}
        >
          <Heart key={String(post.amemByMe)} size={18} fill={post.amemByMe ? "currentColor" : "none"} aria-hidden="true" />
          Amém · {post.amem}
        </button>
        <button
          type="button"
          className="act"
          aria-expanded={open}
          aria-label={`Comentar, ${post.comments.length} comentários`}
          onClick={() => setOpen(!open)}
        >
          <MessageCircle size={18} aria-hidden="true" />
          {post.comments.length}
        </button>
        <button type="button" className="act" aria-label="Compartilhar" onClick={() => share(post)} style={{ marginLeft: "auto", padding: 0, width: 44 }}>
          <Send size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="act"
          style={{ padding: 0, width: 44 }}
          aria-pressed={post.saved}
          aria-label={post.saved ? "Remover dos salvos" : "Salvar"}
          onClick={() => attempt(() => toggleSaved(post.id))}
        >
          <Bookmark size={18} fill={post.saved ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      </div>

      {!open && post.comments.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="muted"
          style={{ background: "none", border: 0, padding: "0 16px 12px", minHeight: 32, fontSize: 13 }}
        >
          Ver {post.comments.length === 1 ? "1 comentário" : `os ${post.comments.length} comentários`}
        </button>
      )}

      {open && (
        <div style={{ padding: "0 14px 14px" }}>
          {post.comments.map((c) => (
            <div key={c.id} className="row" style={{ gap: 8, margin: "0 0 8px", alignItems: "flex-start" }}>
              <PersonAvatar id={c.authorId} name={c.name} size={26} fontSize={10} link />
              <p style={{ margin: 0, fontSize: 14, paddingTop: 3 }}>
                {c.authorId ? <Link to={`/pessoa/${c.authorId}`} className="person-link"><b>{c.name}</b></Link> : <b>{c.name}</b>}{" "}
                <span style={{ color: "var(--text-body)" }}>{c.text}</span>
              </p>
            </div>
          ))}
          <form
            className="row"
            style={{ gap: 8, marginTop: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              attempt(() => addComment(post.id, comment));
              setComment("");
            }}
          >
            <label htmlFor={`c-${post.id}`} className="sr-only">Escreva um comentário</label>
            <input
              id={`c-${post.id}`}
              className="field grow"
              style={{ height: 44, padding: "0 16px", borderRadius: 22, fontSize: 16 }}
              placeholder="Escreva um comentário"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <button type="submit" className="pill lime sm" disabled={!comment.trim()}>Enviar</button>
          </form>
        </div>
      )}
    </article>
  );
}
