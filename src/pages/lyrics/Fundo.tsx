/**
 * Fundo do telão do Base Lyrics: cores, "vídeos" gerados na hora (canvas) e o vídeo
 * que a liderança subiu (MP4/WebM em loop, sem som), com a camada "Escurecer fundo".
 * Usado no telão, na prévia do operador e no controle pelo celular.
 */
import { useEffect, useRef, useState } from "react";
import { Play, Plus } from "lucide-react";
import "./fundo.css";
// @ts-expect-error módulo JS compartilhado
import { BACKGROUNDS, DIM_LEVELS, VIDEO_MAX_BYTES } from "../../../shared/lyrics.js";

export interface Bg { id: string; name: string; css: string; anim?: string; video?: boolean }
export const BGS = BACKGROUNDS as Bg[];
export const DIMS = DIM_LEVELS as (0 | 20 | 40 | 60 | 80)[];
export const bgOf = (id: string) => BGS.find((b) => b.id === id) ?? BGS[0];

type Dot = { x: number; y: number; r: number; v: number; a: number; h: number };

/** Desenha um dos fundos animados num canvas 960x540 (esticado para a tela toda). */
function draw(kind: string, ctx: CanvasRenderingContext2D, t: number, dots: Dot[]) {
  const W = 960;
  const H = 540;
  ctx.clearRect(0, 0, W, H);
  if (kind === "particulas") {
    const g = ctx.createRadialGradient(W / 2, H * 0.4, 40, W / 2, H * 0.4, W * 0.7);
    g.addColorStop(0, "#3A2A66");
    g.addColorStop(1, "#0B0714");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const d of dots) {
      const y = (((d.y - t * d.v * 0.02) % (H + 20)) + H + 20) % (H + 20) - 10;
      const x = d.x + Math.sin(t / 1800 + d.h * 6) * 14;
      ctx.globalAlpha = d.a * (0.6 + 0.4 * Math.sin(t / 700 + d.h * 9));
      ctx.fillStyle = d.h > 0.7 ? "#C6F432" : d.h > 0.35 ? "#B69CFF" : "#F5F0E6";
      ctx.beginPath();
      ctx.arc(x, y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (kind === "ondas") {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#B5532F");
    g.addColorStop(1, "#3A1208");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const cols = ["rgba(255,122,89,.35)", "rgba(255,180,120,.22)", "rgba(60,15,5,.35)", "rgba(255,90,60,.25)"];
    cols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) {
        const y = H * (0.45 + i * 0.12) + Math.sin(x / (140 + i * 40) + t / (2600 - i * 300) + i) * (26 + i * 8) + Math.sin(x / 61 + t / 1700) * 6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    });
  } else if (kind === "luzes") {
    ctx.fillStyle = "#07110B";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    dots.slice(0, 9).forEach((d, i) => {
      const x = W * (0.5 + 0.42 * Math.sin(t / (5200 + i * 700) + d.h * 10));
      const y = H * (0.5 + 0.38 * Math.cos(t / (6100 + i * 500) + d.h * 7));
      const r = 120 + d.r * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col = i % 3 === 0 ? "198,244,50" : i % 3 === 1 ? "36,83,60" : "120,170,40";
      g.addColorStop(0, `rgba(${col},.42)`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.globalCompositeOperation = "source-over";
  } else if (kind === "ceu") {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#08142A");
    g.addColorStop(0.6, "#1B2A44");
    g.addColorStop(1, "#33466B");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const d of dots) {
      ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(t / (900 + d.v * 400) + d.h * 20));
      ctx.fillStyle = "#F5F0E6";
      ctx.fillRect((d.x + t * 0.004) % W, d.y * 0.7, d.r * 0.7, d.r * 0.7);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 4; i++) {
      const x = ((t * (0.006 + i * 0.002) + i * 300) % (W + 500)) - 250;
      const y = H * (0.62 + i * 0.08);
      const c = ctx.createRadialGradient(x, y, 0, x, y, 220);
      c.addColorStop(0, "rgba(160,180,220,.16)");
      c.addColorStop(1, "rgba(160,180,220,0)");
      ctx.fillStyle = c;
      ctx.fillRect(x - 220, y - 220, 440, 440);
    }
  }
}

export function AnimBg({ kind }: { kind: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const dots: Dot[] = Array.from({ length: 110 }, (_, i) => {
      const h = ((i * 9301 + 49297) % 233280) / 233280;
      return { x: (h * 7919) % 960, y: ((i * 131) % 540) + h * 10, r: 1 + h * 3.2, v: 0.6 + ((i * 37) % 10) / 6, a: 0.35 + h * 0.6, h };
    });
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 30) return; // ~30 quadros por segundo bastam e poupam o notebook
      last = t;
      draw(kind, ctx, t, dots);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [kind]);
  return <canvas ref={ref} width={960} height={540} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} aria-hidden="true" />;
}

/** Camada do fundo (vai atrás do texto). `videoSrc` = endereço que dá para tocar. */
export function BgLayer({ bg, dim, videoSrc }: { bg: string; dim: number; videoSrc?: string | null }) {
  const b = bgOf(bg);
  const moving = !!b.anim || !!b.video;
  return (
    <div style={{ position: "absolute", inset: 0, background: b.css, overflow: "hidden" }} aria-hidden="true">
      {b.anim && <AnimBg kind={b.anim} />}
      {b.video && videoSrc && (
        <video key={videoSrc} src={videoSrc} autoPlay loop muted playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      )}
      {moving && dim > 0 && <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${dim / 100})` }} />}
    </div>
  );
}

/**
 * Painel "Fundo" + "Escurecer fundo" (no operador e no celular).
 * `onUpload` recebe o arquivo já conferido (MP4/WebM até 50 MB); sem ele, não aparece o "+ vídeo".
 */
export function FundoPicker({ bg, dim, hasVideo, videoThumb, onBg, onDim, onUpload, compact }: {
  bg: string;
  dim: number;
  hasVideo: boolean;
  videoThumb?: string | null;
  onBg: (id: string) => void;
  onDim: (level: 0 | 20 | 40 | 60 | 80) => void;
  onUpload?: (file: File, progress: (p: number) => void) => Promise<void>;
  compact?: boolean;
}) {
  const [up, setUp] = useState<{ p: number; err: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pick = async (f: File | undefined) => {
    if (!f || !onUpload) return;
    if (!/^video\/(mp4|webm)$/.test(f.type)) return setUp({ p: 0, err: "Só vídeo MP4 ou WebM." });
    if (f.size > (VIDEO_MAX_BYTES as number)) return setUp({ p: 0, err: "Vídeo grande demais (até 50 MB)." });
    setUp({ p: 0, err: "" });
    try {
      await onUpload(f, (p) => setUp({ p, err: "" }));
      setUp(null);
    } catch (e) {
      setUp({ p: 0, err: (e as Error).message || "Não deu para subir o vídeo." });
    }
  };
  const list = BGS.filter((b) => !b.video || hasVideo);
  const cur = bgOf(bg);
  return (
    <div className={`fp ${compact ? "fp-c" : ""}`}>
      <div className="fp-row">
        <b>Fundo</b>
        <small>{cur.name}</small>
      </div>
      <div className="fp-grid">
        {list.map((b) => (
          <button key={b.id} type="button" className={`fp-bg ${bg === b.id ? "on" : ""}`} style={{ background: b.css }} aria-label={b.name} title={b.name} aria-pressed={bg === b.id} onClick={() => onBg(b.id)}>
            {b.video && videoThumb && <video src={videoThumb} muted playsInline preload="metadata" />}
            {(b.anim || b.video) && <span className="fp-play"><Play size={10} fill="currentColor" /></span>}
          </button>
        ))}
        {onUpload && (
          <button type="button" className="fp-bg fp-add" onClick={() => input.current?.click()} disabled={!!up && !up.err}>
            {up && !up.err ? `${Math.round(up.p * 100)}%` : <><Plus size={14} /> vídeo</>}
          </button>
        )}
        <input ref={input} type="file" accept="video/mp4,video/webm" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {up?.err && <p className="fp-err" role="alert">{up.err}</p>}
      <div className="fp-row">
        <b>Escurecer fundo</b>
        <small>{dim ? `${dim}% mais escuro` : "sem escurecer"}</small>
      </div>
      <div className="fp-dim" role="radiogroup" aria-label="Escurecer fundo">
        {DIMS.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={dim === d} aria-label={`${d}%`} className={d <= dim ? "on" : ""} onClick={() => onDim(d)} />
        ))}
      </div>
      {!compact && <p className="fp-help">Mais escuro deixa o logo da Base e a letra em destaque. O vídeo roda em loop, sem som.</p>}
    </div>
  );
}
