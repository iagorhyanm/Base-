import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Gamepad2, QrCode, Star } from "lucide-react";
import { BackButton } from "../../components/BackButton";
import { callServer, onCheckinChange } from "../../data/store";
import { Abas } from "../../components/Conquistas";
import { diaCurto, hora } from "./common";

interface Item { id: string; source: "checkin" | "base_root" | "licao" | "outro"; label: string; points: number; at: number }
interface Resp { quarterTotal: number; total: number; position: number; players: number; nextGap: number | null; items: Item[] }

const FILTROS = [
  { label: "Tudo", src: null },
  { label: "Check-ins", src: "checkin" },
  { label: "Jogos", src: "base_root" },
  { label: "Lição", src: "licao" },
] as const;

const ICONE = {
  checkin: { Icon: QrCode, c: "#C6F432" },
  base_root: { Icon: Gamepad2, c: "#B69CFF" },
  licao: { Icon: BookOpen, c: "#FFD23F" },
  outro: { Icon: Star, c: "#5BC0EB" },
};

const quando = (t: number) => {
  const d = new Date(t);
  const hoje = new Date();
  const ontem = new Date(hoje.getTime() - 86_400_000);
  if (d.toDateString() === hoje.toDateString()) return `Hoje, ${hora(t)}`;
  if (d.toDateString() === ontem.toDateString()) return `Ontem, ${hora(t)}`;
  return `${diaCurto(t)}, ${hora(t)}`;
};

/** Meus pontos: total do trimestre, posição na Base e histórico (do livro de pontos). */
export default function Pontos() {
  const [r, setR] = useState<Resp | null>(null);
  const [err, setErr] = useState("");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["label"]>("Tudo");

  const load = useCallback(() => callServer<Resp>("myPoints").then(setR).catch((e) => setErr(e instanceof Error ? e.message : "Não deu para carregar.")), []);
  useEffect(() => {
    load();
    return onCheckinChange(load);
  }, [load]);

  const src = FILTROS.find((f) => f.label === filtro)?.src;
  const items = r ? r.items.filter((i) => !src || i.source === src) : [];

  return (
    <main className="page" style={{ paddingBottom: 110 }}>
      <header className="topbar" style={{ paddingBottom: 8 }}>
        <BackButton />
        <h1 className="title-l grow">Meus pontos</h1>
      </header>

      {err && <p className="px muted">{err}</p>}

      <section className="px">
        <div className="blk lime" style={{ borderRadius: 32, padding: "20px 18px" }}>
          <svg className="blk-shape" aria-hidden="true" width="220" height="220" viewBox="0 0 100 100" style={{ right: -70, top: -60 }}>
            <circle cx="50" cy="50" r="40" fill="none" stroke="#07110B" strokeWidth="14" />
          </svg>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>Total no trimestre</div>
          <div className="pop" style={{ fontWeight: 900, fontSize: 64, lineHeight: 1, letterSpacing: -2.5, margin: "6px 0 10px" }}>
            {r ? r.quarterTotal.toLocaleString("pt-BR") : "..."}
          </div>
          {r && (
            <div className="row" style={{ gap: 8, justifyContent: "space-between", fontSize: 14, fontWeight: 700 }}>
              <span>{r.position}º lugar na Base</span>
              {r.nextGap !== null && r.position > 1 && <span>faltam {r.nextGap} pro {r.position - 1}º</span>}
              {r.position === 1 && r.quarterTotal > 0 && <span>você está na frente</span>}
            </div>
          )}
          {r && r.nextGap !== null && r.position > 1 && (
            <div aria-hidden="true" style={{ height: 8, borderRadius: 4, background: "rgba(7,17,11,.15)", marginTop: 10, overflow: "hidden" }}>
              <div className="fill-bar" style={{ height: "100%", borderRadius: 4, background: "#07110B", width: "100%", transform: `scaleX(${Math.max(0.04, r.quarterTotal / (r.quarterTotal + r.nextGap))})`, animation: "none", transition: "transform var(--d5) var(--e-io)" }} />
            </div>
          )}
        </div>
      </section>

      <div className="px" style={{ margin: "14px 0 10px" }}>
        <Abas abas={FILTROS.map((f) => f.label)} aba={filtro} onChange={setFiltro} label="Filtrar histórico" />
      </div>

      <ul className="px stack" style={{ listStyle: "none", margin: 0, gap: 4 }}>
        {r && items.length === 0 && <li className="muted" style={{ padding: "20px 0" }}>Nada por aqui ainda. Faça um check-in, jogue o Base Root ou complete a lição da semana.</li>}
        {items.map((i) => {
          const { Icon, c } = ICONE[i.source] ?? ICONE.outro;
          return (
            <li key={i.id} className="row" style={{ gap: 12, padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ width: 42, height: 42, borderRadius: 14, background: c, color: "#07110B", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className="grow" style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 700 }}>{i.label}</span>
                <span className="muted" style={{ fontSize: 13 }}>{quando(i.at)}</span>
              </span>
              <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 18, color: "var(--lime)" }}>+{i.points}</span>
            </li>
          );
        })}
      </ul>

      <div className="cta-bar">
        <Link to="/checkin" className="cta" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, textDecoration: "none" }}>
          <QrCode size={20} aria-hidden="true" /> Fazer check-in
        </Link>
      </div>
    </main>
  );
}
