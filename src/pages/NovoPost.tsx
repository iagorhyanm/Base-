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
        <h1 className="h2" style={{ fontSize: 18 }}>Novo post</h1>
        <button type="button" className="pill lime" disabled={!canPost} onClick={publish}>{busy ? "Postando..." : "Postar"}</button>
      </header>

      <div className="px stack">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }} role="group" aria-label="Tipo de post">
          {TIPOS.map(({ tag: t, label, Icon }) => (
            <button
              key={t}
              type="button"
              className="template"
              aria-pressed={tag === t}
              onClick={() => setTag(t)}
              style={{ height: 76, alignItems: "center", justifyContent: "center", gap: 6, fontSize: 11, fontWeight: 700, padding: 4 }}
            >
              <Icon size={22} aria-hidden="true" />
              {label}
            </button>
          ))}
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
                <img src={image} alt="Prévia da imagem do post" style={{ width: "100%", borderRadius: 20, maxHeight: 360, objectFit: "cover" }} />
                <button type="button" className="icon-btn dark" aria-label="Remover imagem" style={{ position: "absolute", top: 10, right: 10 }} onClick={() => setImage(undefined)}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <label
                htmlFor="foto"
                style={{
                  height: 200, borderRadius: 20, background: "var(--surface-2)", display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center", gap: 8, color: "var(--text-3)", cursor: "pointer",
                }}
              >
                <ImagePlus size={34} strokeWidth={1.8} aria-hidden="true" />
                <span style={{ fontSize: 13, fontWeight: 600 }}>Adicionar foto</span>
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
