/**
 * Toda apresentação vira uma lista de imagens 1920x1080 (uma por slide),
 * para o controle remoto passar slide por slide. Aqui ficam as conversões
 * feitas no próprio navegador: slides da Base e páginas de PDF.
 */
import { LOGO_PATH } from "../../components/Logo";
import { uploadImage } from "../../data/api";

export const W = 1920;
export const H = 1080;

export interface BaseSlide {
  title: string;
  subtitle: string;
  color: string;
}

/** Cores dos slides da Base (fundo e cor do texto). */
export const CORES: { bg: string; fg: string; nome: string }[] = [
  { bg: "#0E1A14", fg: "#F2EAD9", nome: "Verde escuro" },
  { bg: "#C8F169", fg: "#0E1A14", nome: "Lima" },
  { bg: "#F2EAD9", fg: "#0E1A14", nome: "Creme" },
  { bg: "#F08A5D", fg: "#0E1A14", nome: "Laranja" },
  { bg: "#6CC4E8", fg: "#0E1A14", nome: "Azul" },
  { bg: "#B49CF0", fg: "#0E1A14", nome: "Roxo" },
];
export const corDe = (bg: string) => CORES.find((c) => c.bg === bg) ?? CORES[0];

/** Quebra o texto em linhas que cabem na largura. */
function linhas(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = [];
  for (const par of text.split("\n")) {
    let cur = "";
    for (const w of par.split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width > max && cur) {
        out.push(cur);
        cur = w;
      } else cur = t;
    }
    out.push(cur);
  }
  return out;
}

/** Desenha um slide da Base (título grande, subtítulo e a logo no canto). */
export async function desenharSlideBase(s: BaseSlide, canvas = document.createElement("canvas")) {
  await Promise.all([document.fonts.load('900 120px "Archivo"'), document.fonts.load('500 48px "Inter"')]).catch(() => undefined);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const { bg, fg } = corDe(s.color);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const pad = 140;
  const max = W - pad * 2;
  // Título: diminui a letra até caber em até 4 linhas.
  let size = 150;
  let tl: string[] = [];
  const title = s.title.trim().toUpperCase() || " ";
  for (; size >= 64; size -= 8) {
    ctx.font = `900 ${size}px Archivo, system-ui, sans-serif`;
    tl = linhas(ctx, title, max);
    if (tl.length <= 4) break;
  }
  ctx.font = `500 50px Inter, system-ui, sans-serif`;
  const sl = s.subtitle.trim() ? linhas(ctx, s.subtitle.trim(), max).slice(0, 4) : [];
  const lh = size * 0.95;
  const total = tl.length * lh + (sl.length ? 48 + sl.length * 66 : 0);
  let y = (H - total) / 2 + size * 0.8 - 30;
  ctx.fillStyle = fg;
  ctx.font = `900 ${size}px Archivo, system-ui, sans-serif`;
  for (const l of tl) {
    ctx.fillText(l, pad, y);
    y += lh;
  }
  if (sl.length) {
    y += 48 - lh + 66;
    ctx.globalAlpha = 0.85;
    ctx.font = `500 50px Inter, system-ui, sans-serif`;
    for (const l of sl) {
      ctx.fillText(l, pad, y);
      y += 66;
    }
    ctx.globalAlpha = 1;
  }
  // Logo da Base no canto de baixo.
  ctx.save();
  ctx.translate(pad, H - 110);
  ctx.scale(44 / 346, 44 / 346);
  ctx.fill(new Path2D(LOGO_PATH), "evenodd");
  ctx.restore();
  return canvas;
}

const toJpeg = (c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.88);

/** Salva as imagens no servidor (uma por vez, para mostrar o progresso). */
export async function enviarImagens(dataUrls: string[], onProgress: (feitos: number) => void) {
  const out: string[] = [];
  for (const [i, d] of dataUrls.entries()) {
    out.push(await uploadImage(d));
    onProgress(i + 1);
  }
  return out;
}

export async function slidesBaseParaImagens(slides: BaseSlide[]) {
  const out: string[] = [];
  for (const s of slides) out.push(toJpeg(await desenharSlideBase(s)));
  return out;
}

/**
 * Converte cada página do PDF numa imagem 1920x1080 (a página fica centralizada
 * sobre fundo preto se não for 16:9). Chama onPage(n, total) a cada página pronta.
 */
export async function pdfParaImagens(file: File, onPage: (n: number, total: number) => void, onImage: (dataUrl: string) => Promise<void>) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const total = Math.min(doc.numPages, 200);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const page = document.createElement("canvas");
  for (let n = 1; n <= total; n++) {
    onPage(n, total);
    const p = await doc.getPage(n);
    const v1 = p.getViewport({ scale: 1 });
    const scale = Math.min(W / v1.width, H / v1.height);
    const vp = p.getViewport({ scale });
    page.width = Math.round(vp.width);
    page.height = Math.round(vp.height);
    const pctx = page.getContext("2d")!;
    pctx.fillStyle = "#fff";
    pctx.fillRect(0, 0, page.width, page.height);
    await p.render({ canvasContext: pctx, viewport: vp }).promise;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(page, Math.round((W - page.width) / 2), Math.round((H - page.height) / 2));
    await onImage(toJpeg(canvas));
    p.cleanup();
  }
  await doc.destroy();
  return total;
}
