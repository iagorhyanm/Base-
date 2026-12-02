import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ChevronLeft, FileText, Link2, Plus, Presentation, Trash2 } from "lucide-react";
import { BackButton } from "../../components/BackButton";
import { callServer } from "../../data/store";
import { canvaCall, fileUrl, MODE } from "../../data/api";
import { toast } from "../../components/Toast";
import { SOURCE_LABEL, type PresentationView } from "../telao/Projecao";
import { CORES, corDe, desenharSlideBase, enviarImagens, pdfParaImagens, slidesBaseParaImagens, type BaseSlide } from "./render";

/**
 * APRESENTAÇÕES para o telão. Toda apresentação vira uma lista de imagens
 * (uma por slide), para o controle remoto passar slide por slide.
 *  - Slides da Base: editor simples aqui mesmo.
 *  - PDF: convertido no navegador (PowerPoint e Canva exportam PDF).
 *  - Canva por link: com a integração configurada (VITE_CANVA_ENABLED).
 */

const CANVA = import.meta.env.VITE_CANVA_ENABLED === "true";
type Pres = PresentationView & { mine: boolean; base?: BaseSlide[] | null };
type Tela = { k: "lista" } | { k: "base"; pres?: Pres } | { k: "pdf" } | { k: "canva" };

export default function Slides() {
  const [tela, setTela] = useState<Tela>({ k: "lista" });
  const [params, setParams] = useSearchParams();

  // Volta do login do Canva (/slides?canva=ok ou ?canva=erro).
  useEffect(() => {
    const c = params.get("canva");
    if (!c) return;
    if (c === "ok") {
      toast("Conta do Canva conectada.");
      setTela({ k: "canva" });
    } else toast("Não deu para conectar o Canva. Tente de novo.");
    setParams({}, { replace: true });
  }, [params, setParams]);

  const voltar = () => setTela({ k: "lista" });
  return (
    <main className="px stack" style={{ gap: 16, paddingBottom: 40 }}>
      <header className="row" style={{ gap: 8, paddingTop: 12 }}>
        {tela.k === "lista" ? <BackButton /> : <button type="button" className="icon-btn" aria-label="Voltar" onClick={voltar}><ChevronLeft size={22} /></button>}
        <h1 className="title-l" style={{ margin: 0, fontSize: 24 }}>
          {tela.k === "lista" ? "Apresentações" : tela.k === "base" ? "Slides da Base" : tela.k === "pdf" ? "Enviar PDF" : "Importar do Canva"}
        </h1>
      </header>
      {tela.k === "lista" && <Lista onNova={(k) => setTela({ k })} onEditar={(pres) => setTela({ k: "base", pres })} />}
      {tela.k === "base" && <EditorBase pres={tela.pres} onFim={voltar} />}
      {tela.k === "pdf" && <EnviarPdf onFim={voltar} />}
      {tela.k === "canva" && <ImportarCanva onFim={voltar} />}
    </main>
  );
}

// ---------------------------------------------------------------- lista

function Lista({ onNova, onEditar }: { onNova: (k: "base" | "pdf" | "canva") => void; onEditar: (p: Pres) => void }) {
  const [list, setList] = useState<Pres[] | null>(null);
  const load = useCallback(() => callServer<Pres[]>("presentations").then(setList).catch((e) => toast(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const apagar = async (p: Pres) => {
    if (!confirm(`Apagar "${p.title}"?`)) return;
    await callServer("presentationDelete", { id: p.id }).catch((e) => toast(e.message));
    load();
  };

  return (
    <>
      <div className="stack" style={{ gap: 8 }}>
        <span className="eyebrow">Nova apresentação</span>
        <button type="button" className="card row slide-new" onClick={() => onNova("base")}>
          <Presentation size={22} color="var(--lime)" aria-hidden="true" />
          <span className="stack" style={{ gap: 2 }}><b>Slides da Base</b><span className="muted small">Título, subtítulo e cor. Pronto em 1 minuto.</span></span>
        </button>
        <button type="button" className="card row slide-new" onClick={() => onNova("pdf")}>
          <FileText size={22} color="var(--lime)" aria-hidden="true" />
          <span className="stack" style={{ gap: 2 }}><b>PDF (do PowerPoint ou do Canva)</b><span className="muted small">Cada página vira um slide.</span></span>
        </button>
        {CANVA && (
          <button type="button" className="card row slide-new" onClick={() => onNova("canva")}>
            <Link2 size={22} color="var(--lime)" aria-hidden="true" />
            <span className="stack" style={{ gap: 2 }}><b>Link do Canva</b><span className="muted small">Cole o link do design e o app importa as páginas.</span></span>
          </button>
        )}
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <span className="eyebrow">Prontas para o telão</span>
        {!list && <p className="muted small">Carregando...</p>}
        {list && !list.length && <p className="muted small" style={{ margin: 0 }}>Nenhuma apresentação ainda.</p>}
        {list?.map((p) => (
          <div key={p.id} className="card row" style={{ gap: 12, alignItems: "center" }}>
            {p.slides[0] && <img src={fileUrl(p.slides[0])} alt="" width={96} height={54} style={{ borderRadius: 8, objectFit: "cover", background: "#000", flexShrink: 0 }} />}
            <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
              <b className="ellipsis">{p.title}</b>
              <span className="muted small">
                <span className="proj-src" style={{ marginRight: 6 }}>{SOURCE_LABEL[p.source]}</span>
                {p.slides.length} {p.slides.length === 1 ? "slide" : "slides"}{p.createdBy ? ` · ${p.createdBy}` : ""}
              </span>
            </span>
            {p.source === "base" && p.base && <button type="button" className="pill outline sm" onClick={() => onEditar(p)}>Editar</button>}
            <button type="button" className="icon-btn" aria-label={`Apagar ${p.title}`} onClick={() => apagar(p)}><Trash2 size={18} /></button>
          </div>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>Para projetar: abra o Controle remoto, toque em Slides e escolha a apresentação.</p>
    </>
  );
}

// ---------------------------------------------------------------- slides da Base

function Previa({ s }: { s: BaseSlide }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) desenharSlideBase(s, ref.current);
  }, [s]);
  return <canvas ref={ref} className="slide-prev" aria-label={`Prévia: ${s.title || "slide sem título"}`} role="img" />;
}

function EditorBase({ pres, onFim }: { pres?: Pres; onFim: () => void }) {
  const [title, setTitle] = useState(pres?.title ?? "");
  const [slides, setSlides] = useState<BaseSlide[]>(pres?.base?.length ? pres.base : [{ title: "", subtitle: "", color: CORES[0].bg }]);
  const [sel, setSel] = useState(0);
  const [prog, setProg] = useState("");
  const s = slides[Math.min(sel, slides.length - 1)];
  const set = (patch: Partial<BaseSlide>) => setSlides(slides.map((x, i) => (i === sel ? { ...x, ...patch } : x)));
  const mover = (d: number) => {
    const j = sel + d;
    if (j < 0 || j >= slides.length) return;
    const n = [...slides];
    [n[sel], n[j]] = [n[j], n[sel]];
    setSlides(n);
    setSel(j);
  };

  const salvar = async () => {
    if (!title.trim()) return toast("Dê um nome à apresentação.");
    if (slides.some((x) => !x.title.trim())) return toast("Todo slide precisa de um título.");
    try {
      setProg("Desenhando os slides...");
      const imgs = await slidesBaseParaImagens(slides);
      const urls = await enviarImagens(imgs, (n) => setProg(`Enviando slide ${n} de ${imgs.length}`));
      await callServer("presentationSave", { id: pres?.id, title, source: "base", slides: urls, base: slides });
      toast("Apresentação salva.");
      onFim();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não deu para salvar.");
      setProg("");
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <label className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Nome da apresentação</span>
        <input className="field" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Lição 9 · abertura" />
      </label>
      <Previa s={s} />
      <div className="row slide-strip" role="tablist" aria-label="Slides">
        {slides.map((x, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === sel} className={`slide-chip${i === sel ? " on" : ""}`} style={{ background: corDe(x.color).bg, color: corDe(x.color).fg }} onClick={() => setSel(i)}>
            {i + 1}
          </button>
        ))}
        {slides.length < 60 && (
          <button
            type="button"
            className="slide-chip add"
            aria-label="Novo slide"
            onClick={() => {
              setSlides([...slides, { title: "", subtitle: "", color: s.color }]);
              setSel(slides.length);
            }}
          >
            <Plus size={18} />
          </button>
        )}
      </div>
      <label className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Título do slide {sel + 1}</span>
        <textarea className="field" rows={2} maxLength={120} value={s.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex.: Verso para memorizar" />
      </label>
      <label className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Subtítulo (opcional)</span>
        <textarea className="field" rows={3} maxLength={240} value={s.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="[Texto do slide]" />
      </label>
      <div className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Cor</span>
        <div className="row" role="radiogroup" aria-label="Cor do slide" style={{ gap: 8, flexWrap: "wrap" }}>
          {CORES.map((c) => (
            <button key={c.bg} type="button" role="radio" aria-checked={s.color === c.bg} aria-label={c.nome} className={`slide-cor${s.color === c.bg ? " on" : ""}`} style={{ background: c.bg }} onClick={() => set({ color: c.bg })} />
          ))}
        </div>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="pill outline sm" disabled={sel === 0} onClick={() => mover(-1)}><ArrowUp size={16} aria-hidden="true" /> Antes</button>
        <button type="button" className="pill outline sm" disabled={sel === slides.length - 1} onClick={() => mover(1)}><ArrowDown size={16} aria-hidden="true" /> Depois</button>
        {slides.length > 1 && (
          <button
            type="button"
            className="pill outline sm"
            onClick={() => {
              setSlides(slides.filter((_, i) => i !== sel));
              setSel(Math.max(0, sel - 1));
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Tirar este slide
          </button>
        )}
      </div>
      <button type="button" className="cta" disabled={!!prog} onClick={salvar}>{prog || "Salvar apresentação"}</button>
    </div>
  );
}

// ---------------------------------------------------------------- PDF

function EnviarPdf({ onFim }: { onFim: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [origem, setOrigem] = useState<"pptx" | "canva" | "pdf">("pptx");
  const [prog, setProg] = useState("");
  const [err, setErr] = useState("");

  const escolher = (f: File | null) => {
    setErr("");
    if (!f) return;
    if (/\.(pptx?|key|odp)$/i.test(f.name)) {
      setErr("Arquivo do PowerPoint não converte aqui. No PowerPoint, vá em Arquivo › Exportar › PDF (ou Salvar como › PDF) e envie o PDF.");
      return;
    }
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) {
      setErr("Envie um arquivo PDF.");
      return;
    }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").slice(0, 80));
  };

  const enviar = async () => {
    if (!file) return;
    try {
      const urls: string[] = [];
      let total = 0;
      await pdfParaImagens(
        file,
        (n, t) => {
          total = t;
          setProg(`Convertendo slide ${n} de ${t}`);
        },
        async (img) => {
          urls.push((await enviarImagens([img], () => undefined))[0]);
        },
      );
      setProg(`Salvando ${total} slides...`);
      await callServer("presentationSave", { title: title || file.name, source: origem, slides: urls });
      toast(`Pronto: ${total} ${total === 1 ? "slide" : "slides"}.`);
      onFim();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu para converter esse PDF.");
      setProg("");
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card stack" style={{ gap: 6 }}>
        <b>Como gerar o PDF</b>
        <span className="muted small"><b>PowerPoint:</b> Arquivo › Exportar › PDF.</span>
        <span className="muted small"><b>Canva:</b> Compartilhar › Baixar › PDF padrão.</span>
        <span className="muted small">Animações e vídeos de dentro da apresentação não passam: cada página vira uma imagem.</span>
      </div>
      <label className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Arquivo PDF</span>
        <input type="file" accept="application/pdf,.pdf,.ppt,.pptx" className="field" onChange={(e) => escolher(e.target.files?.[0] ?? null)} disabled={!!prog} />
      </label>
      {err && <div role="alert" style={{ color: "var(--root-orange)", fontWeight: 600, fontSize: 14, lineHeight: 1.45 }}>{err}</div>}
      {file && (
        <>
          <label className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">Nome da apresentação</span>
            <input className="field" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">Feito no</span>
            <div className="row" role="radiogroup" aria-label="Onde a apresentação foi feita" style={{ gap: 8 }}>
              {(["pptx", "canva", "pdf"] as const).map((o) => (
                <button key={o} type="button" role="radio" aria-checked={origem === o} className={`pill sm ${origem === o ? "lime" : "outline"}`} onClick={() => setOrigem(o)}>
                  {{ pptx: "PowerPoint", canva: "Canva", pdf: "Outro" }[o]}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="cta" disabled={!!prog} onClick={enviar} aria-live="polite">{prog || "Converter e salvar"}</button>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Canva por link

function ImportarCanva({ onFim }: { onFim: () => void }) {
  const [status, setStatus] = useState<{ connected: boolean } | null>(null);
  const [link, setLink] = useState("");
  const [title, setTitle] = useState("");
  const [prog, setProg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    canvaCall<{ connected: boolean }>("status").then(setStatus).catch((e) => setErr(e.message));
  }, []);

  const conectar = async () => {
    try {
      const r = await canvaCall<{ url: string }>("connect", {});
      location.href = r.url;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu para conectar.");
    }
  };

  const importar = async () => {
    setErr("");
    if (!/canva\.com\/design\/[A-Za-z0-9_-]+/.test(link)) return setErr("Cole o link de um design do Canva (canva.com/design/...).");
    try {
      setProg("Pedindo as páginas ao Canva...");
      let job = await canvaCall<{ jobId: string }>("import", { link });
      // O Canva exporta em segundo plano: pergunta de tempos em tempos (respeitando o limite de pedidos).
      for (let i = 0, wait = 1500; i < 60; i++, wait = Math.min(5000, wait + 500)) {
        await new Promise((ok) => setTimeout(ok, wait));
        const r = await canvaCall<{ status: string; pages?: number; done?: number; id?: string }>("job", { jobId: job.jobId, title });
        if (r.status === "success" && r.id) {
          toast(`Pronto: ${r.pages} ${r.pages === 1 ? "página" : "páginas"} importadas.`);
          return onFim();
        }
        setProg(r.status === "downloading" ? `Baixando página ${r.done ?? 0} de ${r.pages ?? "?"}` : "O Canva está exportando as páginas...");
        job = { jobId: job.jobId };
      }
      throw new Error("O Canva demorou demais. Tente de novo.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu para importar.");
      setProg("");
    }
  };

  if (MODE === "demo") return <p className="muted">A importação do Canva só funciona com o servidor da Base.</p>;
  if (!status) return <p className="muted small">{err || "Conferindo a conta do Canva..."}</p>;
  if (!status.connected) {
    return (
      <div className="stack" style={{ gap: 12 }}>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Conecte sua conta do Canva uma vez. Depois é só colar o link do design.</p>
        <button type="button" className="cta" onClick={conectar}>Conectar com o Canva</button>
        {err && <div role="alert" style={{ color: "var(--root-orange)", fontWeight: 600 }}>{err}</div>}
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: 14 }}>
      <label className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Link do design</span>
        <input className="field" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.canva.com/design/..." disabled={!!prog} />
      </label>
      <label className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Nome da apresentação (opcional)</span>
        <input className="field" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} disabled={!!prog} />
      </label>
      <span className="muted small">Animações e vídeos não passam: cada página vira uma imagem.</span>
      {err && <div role="alert" style={{ color: "var(--root-orange)", fontWeight: 600, fontSize: 14 }}>{err}</div>}
      <button type="button" className="cta" disabled={!!prog || !link} onClick={importar} aria-live="polite">{prog || "Importar"}</button>
    </div>
  );
}
