import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Check, GripVertical, ImagePlus, Play, Trash2, X } from "lucide-react";
import { rootCall } from "../../data/store";
import { fileUrl, uploadBig, uploadImage } from "../../data/api";
import { attempt, toast } from "../../components/Toast";
import { resizeImage } from "../../utils";
import { ANS, Letter, RootLogo, type RootQuestion } from "./common";
import { startGame, type Quiz } from "./RootLista";
import { BackButton } from "../../components/BackButton";

const newQuestion = (): RootQuestion => ({
  id: crypto.randomUUID().slice(0, 8), type: "quiz", text: "", options: ["", "", "", ""], correct: [0], timeLimit: 20, pointsMode: "normal", image: null,
});

const META_TIPO = { quiz: "Quiz", vf: "Verdadeiro ou falso" };

export default function RootEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [quizId, setQuizId] = useState(id);
  const [title, setTitle] = useState("Quiz da Lição [Nº]");
  const [qs, setQs] = useState<RootQuestion[]>([newQuestion()]);
  const [cur, setCur] = useState(0);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [bg, setBg] = useState<string | null>(null);
  const [bgUp, setBgUp] = useState<number | null>(null);
  const bgInput = useRef<HTMLInputElement>(null);
  const drag = useRef<number | null>(null);

  useEffect(() => {
    if (!id) return;
    rootCall<Quiz[]>("list", { col: "root_quizzes" })
      .then((list) => {
        const q = list.find((x) => x.id === id);
        if (q) {
          setTitle(q.data.title);
          setQs(q.data.questions?.length ? q.data.questions : [newQuestion()]);
          setBg((q.data as { background?: string | null }).background ?? null);
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  const q = qs[cur] ?? qs[0];
  const update = (patch: Partial<RootQuestion>) => setQs(qs.map((x, i) => (i === cur ? { ...x, ...patch } : x)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= qs.length || from === to) return;
    const next = [...qs];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setQs(next);
    setCur(to);
  };
  const setType = (type: "quiz" | "vf") =>
    update(type === "vf" ? { type, options: ["Verdadeiro", "Falso"], correct: [q.correct[0] === 1 ? 1 : 0] } : { type, options: q.type === "vf" ? ["", "", "", ""] : q.options });
  const toggleCorrect = (i: number) => {
    const has = q.correct.includes(i);
    const next = has ? q.correct.filter((c) => c !== i) : [...q.correct, i].sort();
    update({ correct: q.type === "vf" ? [i] : next.length ? next : q.correct });
  };

  const problems = qs
    .map((x, i) => (!x.text.trim() ? `Pergunta ${i + 1} sem texto` : x.options.filter((o) => o.trim()).length < 2 ? `Pergunta ${i + 1} precisa de 2 opções` : null))
    .filter(Boolean);

  async function save() {
    const data = { title: title.trim() || "Quiz da Base", background: bg, questions: qs.map((x) => ({ ...x, options: x.type === "vf" ? x.options : x.options.map((o) => o.trim()) })) };
    if (quizId) await rootCall("update", { col: "root_quizzes", id: quizId, data });
    else {
      const created = await rootCall<{ id: string }>("create", { col: "root_quizzes", data });
      setQuizId(created.id);
      window.history.replaceState(null, "", `/root/editar/${created.id}`);
      return created.id;
    }
    return quizId;
  }

  /** Fundo do quiz: JPG, PNG, WebP ou GIF até 10 MB (o GIF continua animado). */
  const pickBg = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) return toast("Só imagem JPG, PNG, WebP ou GIF.");
    if (f.size > 10 * 1024 * 1024) return toast("Imagem grande demais (até 10 MB).");
    setBgUp(0);
    attempt(async () => setBg(await uploadBig(f, setBgUp)), "Fundo do quiz pronto. Salve o rascunho.").finally(() => setBgUp(null));
  };

  if (loading) return <div className="root-wide" style={{ padding: 40 }}>Carregando...</div>;

  return (
    <div className="root-wide" style={{ display: "flex", flexDirection: "column" }}>
      <header className="row" style={{ flexWrap: "wrap", gap: 16, padding: "16px 28px", borderBottom: "1px solid var(--line)" }}>
        <BackButton fallback="/root" />
        <RootLogo size={24} />
        <label htmlFor="titulo" className="sr-only">Nome do quiz</label>
        <input id="titulo" className="field" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: "1 1 240px", minWidth: 0, height: 44, padding: "0 16px", borderRadius: 12, fontSize: 16, fontWeight: 700 }} />
        <span className="row" style={{ gap: 6 }}>
          <button type="button" className="pill outline" disabled={bgUp !== null} onClick={() => bgInput.current?.click()} style={{ gap: 8 }}>
            {bg ? <img src={fileUrl(bg)} alt="" style={{ width: 34, height: 22, objectFit: "cover", borderRadius: 6 }} /> : <ImagePlus size={18} aria-hidden="true" />}
            {bgUp !== null ? `Enviando ${Math.round(bgUp * 100)}%` : bg ? "Trocar fundo" : "Fundo: imagem ou GIF"}
          </button>
          {bg && bgUp === null && (
            <button type="button" className="icon-btn" onClick={() => setBg(null)} aria-label="Tirar o fundo do quiz">
              <X size={18} />
            </button>
          )}
          <input ref={bgInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { pickBg(e.target.files?.[0]); e.target.value = ""; }} />
        </span>
        <button type="button" className="pill outline" disabled={saving} onClick={() => { setSaving(true); attempt(save, "Rascunho salvo").finally(() => setSaving(false)); }}>
          Salvar rascunho
        </button>
        <button
          type="button"
          className="pill lime"
          disabled={saving}
          onClick={() => {
            if (problems.length) return toast(problems[0]!);
            setSaving(true);
            attempt(async () => startGame((await save())!, navigate)).finally(() => setSaving(false));
          }}
        >
          <Play size={18} aria-hidden="true" /> Iniciar ao vivo
        </button>
      </header>

      <div style={{ flex: 1, display: "flex", flexWrap: "wrap" }}>
        <aside aria-label="Perguntas" style={{ flex: "1 1 260px", maxWidth: 340, padding: 20, borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="eyebrow" style={{ fontSize: 12 }}>{qs.length} {qs.length === 1 ? "pergunta" : "perguntas"} · arraste para reordenar</div>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {qs.map((x, i) => (
              <li
                key={x.id}
                draggable
                onDragStart={() => (drag.current = i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (drag.current !== null) move(drag.current, i);
                  drag.current = null;
                }}
                style={{
                  display: "flex", alignItems: "flex-start", gap: 6, padding: "10px 8px 10px 4px", borderRadius: 14,
                  border: `1.5px solid ${i === cur ? "var(--lime)" : "transparent"}`, background: i === cur ? "var(--surface-2)" : "var(--surface)",
                }}
              >
                <GripVertical size={18} color="var(--text-2)" aria-hidden="true" style={{ marginTop: 2, cursor: "grab", flexShrink: 0 }} />
                <button type="button" onClick={() => setCur(i)} aria-current={i === cur} style={{ flex: 1, textAlign: "left", background: "none", border: 0, padding: 0, display: "flex", gap: 10 }}>
                  <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 16, color: i === cur ? "var(--lime)" : "var(--text-2)", minWidth: 20 }}>{i + 1}</span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere" }}>{x.text || "Pergunta sem texto"}</span>
                    <span className="small muted">{META_TIPO[x.type]} · {x.timeLimit} s</span>
                  </span>
                </button>
                <span style={{ display: "flex", flexDirection: "column" }}>
                  <button type="button" className="act" style={{ minWidth: 32, height: 32, border: 0, padding: 0 }} aria-label={`Subir pergunta ${i + 1}`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={16} aria-hidden="true" /></button>
                  <button type="button" className="act" style={{ minWidth: 32, height: 32, border: 0, padding: 0 }} aria-label={`Descer pergunta ${i + 1}`} disabled={i === qs.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={16} aria-hidden="true" /></button>
                </span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => {
              setQs([...qs, newQuestion()]);
              setCur(qs.length);
            }}
            style={{ minHeight: 48, borderRadius: 14, border: "1.5px dashed var(--mid)", background: "transparent", color: "var(--lime)", fontSize: 14, fontWeight: 800 }}
          >
            + Adicionar pergunta
          </button>
        </aside>

        <main style={{ flex: "999 1 560px", minWidth: 0, padding: "24px 32px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
            {(["quiz", "vf"] as const).map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={q.type === t} style={{ minHeight: 40 }} onClick={() => setType(t)}>{META_TIPO[t]}</button>
            ))}
            <span className="grow" />
            <label className="row" style={{ gap: 8, fontSize: 13, color: "var(--text-3)" }}>
              Tempo
              <select className="field" style={{ height: 40, padding: "0 10px", width: "auto", borderRadius: 10 }} value={q.timeLimit} onChange={(e) => update({ timeLimit: Number(e.target.value) })}>
                {[10, 20, 30, 60].map((t) => <option key={t} value={t}>{t} s</option>)}
              </select>
            </label>
            <label className="row" style={{ gap: 8, fontSize: 13, color: "var(--text-3)" }}>
              Pontos
              <select className="field" style={{ height: 40, padding: "0 10px", width: "auto", borderRadius: 10 }} value={q.pointsMode} onChange={(e) => update({ pointsMode: e.target.value as RootQuestion["pointsMode"] })}>
                <option value="normal">Normal (1000)</option>
                <option value="dobro">Dobro (2000)</option>
                <option value="sem">Sem pontos</option>
              </select>
            </label>
            {qs.length > 1 && (
              <button type="button" className="icon-btn" aria-label={`Apagar pergunta ${cur + 1}`} onClick={() => { setQs(qs.filter((_, i) => i !== cur)); setCur(Math.max(0, cur - 1)); }}>
                <Trash2 size={18} aria-hidden="true" />
              </button>
            )}
          </div>

          <label htmlFor="pergunta" className="sr-only">Pergunta</label>
          <textarea
            id="pergunta"
            rows={2}
            value={q.text}
            placeholder="Escreva a pergunta"
            onChange={(e) => update({ text: e.target.value })}
            style={{ padding: "16px 24px", borderRadius: 18, border: 0, background: "var(--text)", color: "var(--on-lime)", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26, textAlign: "center", resize: "none" }}
          />

          {q.image ? (
            <div style={{ position: "relative", alignSelf: "center" }}>
              <img src={q.image} alt="Imagem da pergunta" style={{ maxHeight: 180, borderRadius: 18 }} />
              <button type="button" className="icon-btn dark" aria-label="Tirar imagem" style={{ position: "absolute", top: 8, right: 8 }} onClick={() => update({ image: null })}><Trash2 size={16} aria-hidden="true" /></button>
            </div>
          ) : (
            <label
              style={{ height: 130, borderRadius: 18, border: "2px dashed var(--line)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: "var(--text-2)", fontSize: 14, cursor: "pointer" }}
            >
              <ImagePlus size={30} strokeWidth={1.8} aria-hidden="true" />
              Adicionar imagem (opcional)
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  attempt(async () => update({ image: await uploadImage(await resizeImage(f, 1024)) }));
                }}
              />
            </label>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
            {q.options.map((o, i) => {
              const right = q.correct.includes(i);
              return (
                <div key={i} style={{ minHeight: 72, borderRadius: 16, background: ANS[i], color: "var(--on-lime)", display: "flex", alignItems: "center", gap: 14, padding: "0 14px" }}>
                  <Letter i={i} />
                  <label htmlFor={`op-${i}`} className="sr-only">Opção {"ABCD"[i]}</label>
                  <input
                    id={`op-${i}`}
                    value={o}
                    readOnly={q.type === "vf"}
                    placeholder={i < 2 ? `Opção ${"ABCD"[i]}` : `Opção ${"ABCD"[i]} (opcional)`}
                    onChange={(e) => update({ options: q.options.map((x, k) => (k === i ? e.target.value : x)) })}
                    style={{ flex: 1, minWidth: 0, background: "transparent", border: 0, color: "var(--on-lime)", fontFamily: "var(--font-title)", fontWeight: 800, fontSize: 22 }}
                  />
                  <button
                    type="button"
                    aria-pressed={right}
                    aria-label={`Marcar ${"ABCD"[i]} como certa`}
                    onClick={() => toggleCorrect(i)}
                    style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 22, border: "2.5px solid var(--on-lime)", background: right ? "var(--on-lime)" : "transparent", color: "var(--lime)", display: "flex", alignItems: "center", justifyContent: "center" }}
                  >
                    {right && <Check size={20} strokeWidth={3} aria-hidden="true" />}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            {q.type === "vf" ? "Marque se a afirmação é verdadeira ou falsa." : "Marque a resposta certa no círculo. Dá pra marcar mais de uma. Opções vazias não aparecem no jogo."}
          </p>
        </main>
      </div>
    </div>
  );
}
