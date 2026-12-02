import { useEffect, useRef, useState } from "react";
import { serverNow } from "../../data/store";
import { Stage } from "../root/common";
import { Logo } from "../../components/Logo";

export interface EnvelopeView {
  id: string;
  title: string;
  phase: "coleta" | "sorteio" | "revelacao";
  status: string;
  letters: { id: string; at: number }[];
  drawnAt: number | null;
  revealAt: number | null;
}

/**
 * Linha do tempo do sorteio (ms depois de `drawnAt`, pelo relógio do servidor).
 * O servidor só entrega o pedido aos celulares em drawnAt + 8000 (DRAW_SHOW_MS),
 * que é quando aparece "OLHA SEU CELULAR!".
 */
const T = { gather: 1200, shuffle: 5700, regroup: 6700, reveal: 8000 };
const STEP = 320;
type Etapa = "coleta" | "gather" | "shuffle" | "regroup" | "deal" | "dealt";

/** Número pseudoaleatório fixo para cada envelope (a posição não pula a cada atualização). */
const rnd = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

function etapaAgora(env: EnvelopeView, now: number): Etapa {
  if (env.phase === "coleta") return "coleta";
  if (!env.drawnAt) return "dealt";
  const t = now - env.drawnAt;
  if (t < T.gather) return "gather";
  if (t < T.shuffle) return "shuffle";
  if (t < T.regroup) return "regroup";
  if (t < T.reveal) return "deal";
  return "dealt";
}

function useReducedMotion() {
  const [r, setR] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setR(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return r;
}

/** Posição (em % do palco), giro, escala, profundidade e opacidade de cada envelope. */
function posicao(i: number, n: number, etapa: Etapa, tick: number) {
  if (etapa === "coleta") {
    // Três camadas de profundidade: as de trás menores e mais altas.
    const row = i % 3;
    const col = Math.floor(i / 3);
    const cols = Math.max(1, Math.ceil(n / 3));
    const gap = Math.min(14.5, 78 / Math.max(1, cols - 1));
    // Centraliza o grupo quando há poucos envelopes.
    const start = Math.max(9, 50 - ((cols - 1) * gap + 5) / 2);
    const x = Math.min(92, start + col * gap + row * Math.min(5, gap / 3) + (rnd(i + 1) - 0.5) * Math.min(4, gap / 3));
    const y = 40 + row * 17 + Math.sin(col * 1.1 + row) * 4;
    return { x, y, r: (rnd(i + 3) - 0.5) * 22, sc: [0.82, 1, 1.12][row], z: row + 1, op: 1 };
  }
  if (etapa === "gather" || etapa === "regroup") {
    return { x: 50 + (rnd(i + 11) - 0.5) * 6, y: 58 + (rnd(i + 13) - 0.5) * 6, r: (rnd(i + 17) - 0.5) * 40, sc: 1, z: i + 1, op: 1 };
  }
  if (etapa === "shuffle") {
    // Dois anéis girando em sentidos opostos; o tamanho varia para dar profundidade.
    const a = (i / Math.max(1, n)) * Math.PI * 2 + tick * 0.62 * (i % 2 ? 1 : -1);
    const rad = i % 2 ? 1 : 0.55;
    return {
      x: 50 + Math.cos(a) * 26 * rad, y: 58 + Math.sin(a) * 22 * rad, r: Math.round(Math.sin(a) * 30),
      sc: 0.8 + (0.25 * (Math.sin(a) + 1)) / 2, z: Math.round((Math.sin(a) + 1) * 10), op: 1,
    };
  }
  // Distribuir: explodem para fora da tela em todas as direções.
  const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.3;
  return { x: 50 + Math.cos(a) * 85, y: 56 + Math.sin(a) * 100, r: (rnd(i + 5) - 0.5) * 200, sc: 1.5, z: 1, op: 0 };
}

/** Envelope de oração no telão: chegada de cada pedido e o sorteio. */
export function EnvelopeTelao({ env }: { env: EnvelopeView | null }) {
  const reduce = useReducedMotion();
  const [now, setNow] = useState(serverNow());
  // Envelopes que já estavam aqui quando o telão abriu não fazem a animação de chegada.
  const known = useRef<{ moment: string; ids: Set<string> } | null>(null);
  if (env && known.current?.moment !== env.id) known.current = { moment: env.id, ids: new Set(env.letters.map((l) => l.id)) };

  const etapa = env ? etapaAgora(env, now) : "coleta";
  const animando = etapa !== "coleta" && etapa !== "dealt";

  // Relógio da animação do sorteio (só roda enquanto anima).
  useEffect(() => {
    if (!env || env.phase === "coleta" || !env.drawnAt) return;
    if (serverNow() - env.drawnAt > T.reveal + 500) return;
    // Só redesenha quando muda a etapa ou o passo do embaralhar (a cada ~320 ms), não a cada quadro.
    let last = "";
    const t = setInterval(() => {
      const n = serverNow();
      const el = n - env.drawnAt!;
      const k = `${etapaAgora(env, n)}:${el > T.gather && el < T.shuffle ? Math.floor((el - T.gather) / STEP) : 0}`;
      if (k !== last) {
        last = k;
        setNow(n);
      }
      if (el > T.reveal + 500) clearInterval(t);
    }, 40);
    return () => clearInterval(t);
  }, [env?.phase, env?.drawnAt, env]);

  if (!env) {
    return (
      <Stage label="Envelope de oração">
        <div className="et-bg">
          <div className="proj-center" style={{ gap: 18, position: "relative", zIndex: 2 }}>
            <Logo height={70} />
            <div style={{ fontSize: 26, color: "var(--text-3)" }}>Abra um envelope de oração no controle remoto.</div>
          </div>
        </div>
      </Stage>
    );
  }

  const letters = env.letters;
  const n = letters.length;
  const muitos = n > 40;
  const tick = etapa === "shuffle" && env.drawnAt ? Math.floor((now - env.drawnAt - T.gather) / STEP) : 0;
  const titulo =
    env.phase === "revelacao" ? "Hora da revelação"
    : etapa === "coleta" ? "Escreva seu pedido no app"
    : etapa === "dealt" ? "Sorteio feito"
    : "Hora do sorteio";
  const rodape =
    env.phase === "revelacao" ? "Raspe o envelope no app para descobrir quem escreveu"
    : etapa === "coleta" ? "Cada envelope que chega aparece aqui · ninguém sabe de quem é"
    : etapa === "dealt" ? "Ore por essa pessoa durante a semana"
    : "Embaralhando... ninguém recebe o próprio pedido";
  const dust = muitos ? 8 : 16;

  return (
    <Stage label="Envelope de oração">
      <div className={`et-bg${reduce ? " et-reduce" : ""}${animando ? " et-drawing" : ""}`}>
        <div className={`et-halo${animando ? " hot" : ""}`} aria-hidden="true" />
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {Array.from({ length: dust }, (_, i) => (
            <span
              key={i}
              className="et-dust"
              style={{ left: `${4 + rnd(i + 40) * 92}%`, animationDuration: `${9 + rnd(i + 50) * 9}s`, animationDelay: `${-rnd(i + 60) * 14}s`, width: 3 + Math.round(rnd(i + 70) * 3), height: 3 + Math.round(rnd(i + 70) * 3) }}
            />
          ))}
        </div>

        <div className="et-top">
          <div>
            <div className="et-kicker"><span className="et-dot" aria-hidden="true" />Envelope de oração</div>
            <div key={titulo} className="et-ttl et-title">{titulo}</div>
          </div>
          <div className="et-count" aria-live="polite">
            <div key={n} className="et-ttl et-num">{n}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-2)" }}>{n === 1 ? "pedido" : "pedidos"}</div>
          </div>
        </div>

        {etapa !== "dealt" &&
          letters.map((l, i) => {
            const p = posicao(i, n, etapa, tick);
            const fresh = !known.current!.ids.has(l.id);
            const op = reduce && etapa !== "coleta" ? 0 : p.op;
            const cls = `et-env${etapa === "shuffle" ? " swirl" : etapa === "deal" ? " deal" : ""}${muitos ? " small" : ""}`;
            return (
              // Move com transform (só a placa de vídeo trabalha): o palco tem 1280x720 fixos.
              <div key={l.id} className={cls} style={{ opacity: op, transform: `translate3d(${(p.x * 12.8).toFixed(1)}px, ${(p.y * 7.2).toFixed(1)}px, 0) scale(${p.sc})`, zIndex: p.z }}>
                <div className="et-bob" style={{ animationDelay: `${-rnd(i + 21) * 4.5}s`, animationDuration: `${4 + rnd(i + 23) * 2}s` }}>
                  <div className={fresh && !reduce ? "et-in" : "et-still"}>
                    {fresh && !reduce && <span className="et-trail" aria-hidden="true" />}
                    <div className="et-card" style={{ transform: `rotate(${p.r}deg)` }}>
                      <span className="et-inner" />
                      <span className="et-flap" />
                      <span className="et-seal">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="#EAF3DE" aria-hidden="true">
                          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />
                        </svg>
                      </span>
                    </div>
                    {fresh && !reduce && <span className="et-land" aria-hidden="true" />}
                  </div>
                </div>
              </div>
            );
          })}

        {etapa === "deal" && !reduce && (
          <>
            <span className="et-shock" aria-hidden="true" />
            <span className="et-shock" aria-hidden="true" style={{ animationDelay: "0.25s", borderColor: "var(--lime)" }} />
          </>
        )}

        {etapa === "dealt" && (
          <div className="et-msg" role="status">
            {env.phase === "revelacao" ? (
              <span className="et-big">QUEM<br /><span style={{ color: "var(--lime)" }}>ESCREVEU?</span></span>
            ) : (
              <span className="et-big">OLHA SEU<br /><span style={{ color: "var(--lime)" }}>CELULAR!</span></span>
            )}
            <span style={{ fontSize: 24, color: "var(--text-2)" }}>
              {env.phase === "revelacao" ? "Raspe o envelope no app e descubra" : "Cada um recebeu o pedido de alguém pra orar a semana toda"}
            </span>
          </div>
        )}

        {etapa === "coleta" && n === 0 && (
          <div className="et-msg">
            <span style={{ fontSize: 30, fontWeight: 700, color: "var(--text-2)" }}>Abra o app da Base e escreva seu pedido.</span>
          </div>
        )}

        <div key={rodape} className="et-ttl et-foot">{rodape}</div>
      </div>
    </Stage>
  );
}
