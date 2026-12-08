import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, BookOpen, Camera, Heart, ImagePlus, Plus, Trash2 } from "lucide-react";
import type { PostTag } from "../types";
import { createPost, useAppState } from "../data/store";
import { licao } from "../data/licao";
import { BackButton } from "../components/BackButton";
import { attempt, toast } from "../components/Toast";
import { resizeImage } from "../utils";

const TIPOS: { tag: PostTag; label: string; Icon: typeof Camera }[] = [
  { tag: "Foto", label: "Foto", Icon: Camera },
  { tag: "Testemunho", label: "Testemunho", Icon: Heart },
  { tag: "Versículo", label: "Versículo", Icon: BookOpen },
  { tag: "Enquete", label: "Enquete", Icon: BarChart3 },
];

const COR_TIPO: Record<string, string> = { Foto: "var(--sky)", Testemunho: "var(--coral)", "Versículo": "var(--sun)", Enquete: "var(--violet)" };

const QUEM_VE = ["Toda a Base", "Só o meu PG"];

export default function NovoPost() {
  const s = useAppState();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tag, setTag] = useState<PostTag>("Testemunho");
  const [caption, setCaption] = useState("");
  const [image, setImage] = useState<string>();
  // Marcar o PG ou a lição é opcional.
  const [linked, setLinked] = useState("");
  const [audience, setAudience] = useState(QUEM_VE[0]);
  const [opts, setOpts] = useState(["", ""]);
  const [busy, setBusy] = useState(false);

  const pollOk = tag !== "Enquete" || opts.filter((o) => o.trim()).length >= 2;
  // Foto pode ir sem legenda; enquete precisa da pergunta; o resto precisa de texto.
  const temConteudo = tag === "Enquete" ? caption.trim().length > 0 : caption.trim().length > 0 || !!image;
  const canPost = temConteudo && pollOk && !busy;

  const publish = () => {
    if (!canPost) return;
    setBusy(true);
    attempt(async () => {
      await createPost({
        tag,
        caption: caption.trim(),
        image: tag === "Enquete" ? undefined : image,
        linkedTo: linked,
        audience,
        pollOptions: tag === "Enquete" ? opts.map((o) => o.trim()).filter(Boolean) : undefined,
      });
      toast("Post publicado no feed");
      navigate("/");
    }).finally(() => setBusy(false));
  };

  return (
    <main className="page">
      <header className="topbar" style={{ justifyContent: "space-between", paddingBottom: 20 }}>
        <BackButton close label="Fechar" />
        <h1 className="h2" style={{ fontSize: 20 }}>Novo post</h1>
        <button type="button" className="pill lime" disabled={!canPost} onClick={publish}>{busy ? "Postando..." : "Postar"}</button>
      </header>

      <div className="px stack">
        <div className="grid2" style={{ gap: 8 }} role="group" aria-label="Tipo de post">
          {TIPOS.map(({ tag: t, label, Icon }) => {
            const on = tag === t;
            return (
              <button
                key={t}
                type="button"
                className="pr"
                aria-pressed={on}
                onClick={() => setTag(t)}
                style={{
                  height: 60, borderRadius: 20, border: `1px solid ${on ? COR_TIPO[t] : "var(--border)"}`, background: on ? COR_TIPO[t] : "var(--surface)",
                  color: on ? "var(--on-color)" : "var(--text)", display: "flex", alignItems: "center", gap: 10, padding: "0 14px", fontSize: 15, fontWeight: 700, minWidth: 0,
                }}
              >
                <Icon size={22} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }} />
                {label}
              </button>
            );
          })}
        </div>

        <div>
          <label htmlFor="legenda" className="label">
            {tag === "Enquete" ? "Qual a pergunta?" : image ? "Legenda (opcional)" : tag === "Versículo" ? "Qual versículo?" : "O que Deus fez essa semana?"}
          </label>
          <textarea
            id="legenda"
            rows={4}
            className="field"
            placeholder={tag === "Enquete" ? "Ex.: Qual música a gente canta no sábado?" : "Escreva seu testemunho, um versículo ou um convite..."}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
        </div>

        {tag === "Enquete" ? (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
            <legend className="label">Opções</legend>
            {opts.map((o, i) => (
              <div className="row" key={i} style={{ gap: 8 }}>
                <label htmlFor={`op-${i}`} className="sr-only">Opção {i + 1}</label>
                <input
                  id={`op-${i}`}
                  className="field grow"
                  style={{ height: 48, padding: "0 14px" }}
                  placeholder={`Opção ${i + 1}`}
                  value={o}
                  onChange={(e) => setOpts(opts.map((x, k) => (k === i ? e.target.value : x)))}
                />
                {opts.length > 2 && (
                  <button type="button" className="icon-btn" aria-label={`Remover opção ${i + 1}`} onClick={() => setOpts(opts.filter((_, k) => k !== i))}>
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {opts.length < 4 && (
              <button type="button" className="pill outline sm" style={{ alignSelf: "flex-start" }} onClick={() => setOpts([...opts, ""])}>
                <Plus size={16} aria-hidden="true" /> Adicionar opção
              </button>
            )}
          </fieldset>
        ) : (
          <div>
            <input
              ref={fileRef}
              id="foto"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setImage(await resizeImage(f));
                } catch {
                  toast("Não deu para abrir essa imagem.");
                }
                e.target.value = "";
              }}
            />
            {image ? (
              <div style={{ position: "relative" }}>
                <img src={image} alt="Prévia da imagem do post" style={{ width: "100%", borderRadius: 26, maxHeight: 360, objectFit: "cover" }} />
                <button type="button" className="icon-btn dark" aria-label="Remover imagem" style={{ position: "absolute", top: 10, right: 10 }} onClick={() => setImage(undefined)}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <label
                htmlFor="foto"
                className="pr"
                style={{
                  height: 190, borderRadius: 26, border: "2px dashed var(--green-ink)", background: "var(--surface)", display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center", gap: 10, color: "var(--text-soft)", cursor: "pointer",
                }}
              >
                <span style={{ width: 52, height: 52, borderRadius: 18, background: "var(--surface-2)", color: "var(--lime)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ImagePlus size={26} aria-hidden="true" />
                </span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>Adicionar foto</span>
              </label>
            )}
          </div>
        )}

        <div className="list-box">
          <label className="list-row">
            <span>Marcar</span>
            <select value={linked} onChange={(e) => setLinked(e.target.value)}>
              <option value="">Nada</option>
              {[...new Set([s.user.pg, `Lição ${licao.number}`].filter(Boolean))].map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="list-row">
            <span>Quem vê</span>
            <select value={audience} onChange={(e) => setAudience(e.target.value)}>
              {QUEM_VE.map((q) => <option key={q}>{q}</option>)}
            </select>
          </label>
        </div>
        <p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>
          Posts passam pelos professores da Base antes de aparecer no feed. Nesta versão de teste, o post aparece direto.
        </p>
      </div>
    </main>
  );
}
