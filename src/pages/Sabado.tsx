import { Link } from "react-router-dom";
import { ChevronRight, QrCode, UserPlus } from "lucide-react";
import { classGoingCount, inviteFriend, toggleClassGoing, useAppState } from "../data/store";
import { licao } from "../data/licao";
import { BackButton } from "../components/BackButton";
import { Avatar } from "../components/Avatar";
import { attempt, toast } from "../components/Toast";
import { isoDate, nextSaturday, shortDate } from "../utils";

const CORES = ["#F5F0E6", "#5BC0EB", "#FFD23F", "#B69CFF", "#FF7A59"];

async function convidar() {
  const text = "Bora pra Escola Sabatina da Base Jovem? Sábado, 9h, na Comunidade 21.";
  const url = `${location.origin}/sabado`;
  try {
    if (navigator.share) await navigator.share({ title: "Base 21", text, url });
    else {
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast("Convite copiado. É só colar no WhatsApp.");
    }
    attempt(inviteFriend);
  } catch {
    /* cancelado */
  }
}

export default function Sabado() {
  const s = useAppState();
  const sat = nextSaturday();
  const going = classGoingCount(s);
  const checkedToday = s.user.lastCheckin === isoDate();

  const estudados = s.studyDone.length;

  return (
    <main className="page with-cta" style={{ paddingTop: 14 }}>
      <div className="stack" style={{ gap: 12, padding: "0 14px" }}>
        <div className="blk lime" style={{ borderRadius: 32, minHeight: 280, padding: 18 }}>
          <svg className="blk-shape" aria-hidden="true" width="240" height="240" viewBox="0 0 100 100" style={{ right: -60, bottom: -40 }}>
            <circle cx="50" cy="50" r="46" fill="none" stroke="#07110B" strokeWidth="9" />
            <circle cx="50" cy="50" r="20" fill="#07110B" />
          </svg>
          <div className="row" style={{ justifyContent: "space-between", position: "relative" }}>
            <BackButton dark />
            <button type="button" className="pill dark sm" onClick={convidar}>
              <UserPlus size={16} aria-hidden="true" /> Convidar
            </button>
          </div>
          <div style={{ flex: 1, minHeight: 40 }} />
          <span className="blk-chip" style={{ position: "relative" }}>Sáb · {shortDate(sat)} · 9h</span>
          <h1 className="blk-title" style={{ margin: "10px 0 0", fontSize: 44, letterSpacing: -1.8, position: "relative" }}>
            Escola<br />Sabatina
          </h1>
          <div style={{ fontSize: 15, fontWeight: 700, marginTop: 8, position: "relative" }}>Base Jovem · Comunidade 21</div>
        </div>

        <Link to="/licao" className="blk cream pr" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 24 }}>
          <span
            aria-hidden="true"
            style={{ width: 48, height: 48, flexShrink: 0, borderRadius: 24, background: `conic-gradient(var(--coral) 0 ${(estudados / 6) * 100}%, rgba(7,17,11,.12) 0)`, display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <span style={{ width: 36, height: 36, borderRadius: 18, background: "var(--cream)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 12 }}>{estudados}/6</span>
          </span>
          <span className="grow">
            <span style={{ display: "block", fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: "var(--coral)" }}>Lição {licao.number}</span>
            <span style={{ display: "block", fontWeight: 800, fontSize: 16, lineHeight: 1.15 }}>{licao.title}</span>
            <span className="sr-only">Você estudou {estudados} de 6 dias</span>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>

        <div className="grid2" style={{ gap: 8 }}>
          <div className="card sm">
            <div className="small muted" style={{ fontWeight: 600 }}>Quem dirige</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{licao.teacher}</div>
          </div>
          <div className="card sm">
            <div className="small muted" style={{ fontWeight: 600 }}>Onde</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{licao.room}</div>
          </div>
        </div>

        <section className="card">
          <h2 className="h2">Pra discutir</h2>
          <ol style={{ margin: "8px 0 0", paddingLeft: 20, fontSize: 15, lineHeight: 1.6, color: "var(--text-body)" }}>
            {licao.discussion.map((q, i) => <li key={i}>{q}</li>)}
          </ol>
        </section>

        <section className="card sm row" style={{ gap: 12, minHeight: 64 }} aria-label="Quem vai">
          {going === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>Ninguém confirmou ainda. Seja o primeiro!</p>
          ) : (
            <>
              <div className="faces">
                {s.classGoing && <Avatar ini="EU" color={s.user.avatarColor} image={s.user.avatarImage} label="Você" />}
                {CORES.slice(0, Math.min(5, going - (s.classGoing ? 1 : 0))).map((c) => <Avatar key={c} ini="" color={c} />)}
              </div>
              <span className="grow" style={{ textAlign: "right", fontWeight: 700, fontSize: 15 }}>
                <span style={{ color: "var(--lime)", fontWeight: 900 }}>{going}</span> {going === 1 ? "vai estar lá" : "vão estar lá"}
              </span>
            </>
          )}
        </section>

        {checkedToday ? (
          <div className="blk sky" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 24 }}>
            <QrCode size={26} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span className="grow" style={{ fontWeight: 800, fontSize: 15 }}>Presença confirmada hoje</span>
          </div>
        ) : (
          <Link to="/checkin" className="blk sky pr" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 24 }}>
            <QrCode size={26} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span className="grow">
              <span style={{ display: "block", fontWeight: 800, fontSize: 15 }}>Check-in na sala</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>
                Leia o QR e ganhe pontos · {s.user.saturdays} {s.user.saturdays === 1 ? "sábado" : "sábados"} na classe
              </span>
            </span>
          </Link>
        )}
      </div>

      <div className="cta-bar">
        <button type="button" className={`cta${s.classGoing ? " done" : ""}`} aria-pressed={s.classGoing} onClick={() => attempt(toggleClassGoing)}>
          {s.classGoing ? "Te vejo no sábado!" : "Vou estar na classe"}
        </button>
      </div>
    </main>
  );
}
