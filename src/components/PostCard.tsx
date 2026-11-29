import { useState } from "react";
import { Bookmark, Heart, MessageCircle, Send } from "lucide-react";
import type { Post } from "../types";
import { addComment, toggleAmem, toggleSaved, votePostPoll } from "../data/store";
import { Avatar } from "./Avatar";
import { attempt, toast } from "./Toast";
import { timeAgo } from "../utils";

async function share(post: Post) {
  const url = `${location.origin}/#post-${post.id}`;
  const text = `${post.authorName} na Base: ${post.caption}`;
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

  return (
    <article className="post" id={`post-${post.id}`}>
      <div className="row px" style={{ paddingBottom: 10 }}>
        <Avatar ini={post.authorIni} color={post.avatarColor} />
        <div className="grow">
          <div style={{ fontWeight: 700, fontSize: 14 }}>{post.authorName}</div>
          <div className="small muted">{post.pg} · {timeAgo(post.createdAt)}</div>
        </div>
        <span className="tag">{post.tag}</span>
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
        <div className="px stack" style={{ gap: 8, marginTop: 4 }}>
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
                <span className="bar" style={{ width: voted ? `${pct}%` : "0%" }} />
                <span className="lbl">{o.label}</span>
                {voted && <span className="pct">{pct}%</span>}
              </button>
            );
          })}
          <span className="small muted">{voted ? `${total} votos` : "Toque para votar"}</span>
        </div>
      )}

      <div className="post-actions">
        <button
          type="button"
          className="act"
          aria-pressed={post.amemByMe}
          aria-label={`Amém, ${post.amem}`}
          onClick={() => attempt(() => toggleAmem(post.id))}
        >
          <Heart size={22} fill={post.amemByMe ? "currentColor" : "none"} aria-hidden="true" />
          {post.amem}
        </button>
        <button
          type="button"
          className="act"
          aria-expanded={open}
          aria-label={`Comentar, ${post.comments.length} comentários`}
          onClick={() => setOpen(!open)}
        >
          <MessageCircle size={22} aria-hidden="true" />
          {post.comments.length}
        </button>
        <button type="button" className="act" aria-label="Compartilhar" onClick={() => share(post)}>
          <Send size={22} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="act"
          style={{ marginLeft: "auto" }}
          aria-pressed={post.saved}
          aria-label={post.saved ? "Remover dos salvos" : "Salvar"}
          onClick={() => attempt(() => toggleSaved(post.id))}
        >
          <Bookmark size={22} fill={post.saved ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      </div>

      <p className="caption"><b>{post.authorName}</b> {post.caption}</p>

      {!open && post.comments.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="muted"
          style={{ background: "none", border: 0, padding: "6px 20px", minHeight: 32, fontSize: 13 }}
        >
          Ver {post.comments.length === 1 ? "1 comentário" : `os ${post.comments.length} comentários`}
        </button>
      )}

      {open && (
        <div className="px" style={{ marginTop: 10 }}>
          {post.comments.map((c) => (
            <p key={c.id} style={{ margin: "0 0 6px", fontSize: 14 }}>
              <b>{c.name}</b> <span style={{ color: "var(--text-body)" }}>{c.text}</span>
            </p>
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
              style={{ height: 44, padding: "0 16px", borderRadius: 22, fontSize: 14 }}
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
