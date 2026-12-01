import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Gamepad2, QrCode, Star } from "lucide-react";
import { BackButton } from "../../components/BackButton";
import { callServer, onCheckinChange } from "../../data/store";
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
  checkin: { Icon: QrCode, c: "#C8F169" },
  base_root: { Icon: Gamepad2, c: "#B49CF0" },
  licao: { Icon: BookOpen, c: "#E6C99A" },
  outro: { Icon: Star, c: "#6CC4E8" },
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
        <div style={{ background: "var(--surface)", borderRadius: 26, padding: "22px 20px" }}>
          <div className="eyebrow">Total no trimestre</div>
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 64, lineHeight: 1, color: "var(--lime)", margin: "6px 0" }}>
            {r ? r.quarterTotal.toLocaleString("pt-BR") : "..."}
          </div>
          {r && (
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <span className="tag">{r.position}º lugar na Base</span>
              {r.nextGap !== null && r.position > 1 && <span className="muted" style={{ fontSize: 14 }}>faltam {r.nextGap} pro {r.position - 1}º</span>}
              {r.position === 1 && r.quarterTotal > 0 && <span className="muted" style={{ fontSize: 14 }}>você está na frente</span>}
            </div>
          )}
        </div>
      </section>

      <div className="px row" role="tablist" aria-label="Filtrar histórico" style={{ gap: 8, margin: "16px 0 8px", overflowX: "auto" }}>
        {FILTROS.map((f) => (
          <button key={f.label} type="button" role="tab" aria-selected={f.label === filtro} className={`pill sm${f.label === filtro ? "" : " outline"}`}
            style={f.label === filtro ? { background: "var(--text)", color: "var(--bg)" } : undefined} onClick={() => setFiltro(f.label)}>
            {f.label}
          </button>
        ))}
      </div>

      <ul className="px stack" style={{ listStyle: "none", margin: 0, gap: 4 }}>
        {r && items.length === 0 && <li className="muted" style={{ padding: "20px 0" }}>Nada por aqui ainda. Faça um check-in, jogue o Base Root ou complete a lição da semana.</li>}
        {items.map((i) => {
          const { Icon, c } = ICONE[i.source] ?? ICONE.outro;
          return (
            <li key={i.id} className="row" style={{ gap: 12, padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ width: 42, height: 42, borderRadius: 14, background: c, color: "#0E1A14", display: "grid", placeItems: "center", flexShrink: 0 }}>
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
