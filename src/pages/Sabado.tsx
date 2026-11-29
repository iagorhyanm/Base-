import { Link } from "react-router-dom";
import { QrCode } from "lucide-react";
import { checkinClass, classGoingCount, inviteFriend, toggleClassGoing, useAppState } from "../data/store";
import { licao } from "../data/licao";
import { BackButton } from "../components/BackButton";
import { Avatar } from "../components/Avatar";
import { attempt, toast } from "../components/Toast";
import { isoDate, nextSaturday, shortDate } from "../utils";

const CORES = ["#F2EAD9", "#9FD4B0", "#E6C99A", "#BFC9BC", "#C8F169"];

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

  return (
    <main className="page with-cta">
      <div className="card lime" style={{ borderRadius: "0 0 28px 28px", minHeight: 280, padding: 20, display: "flex", flexDirection: "column" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <BackButton dark />
          <button type="button" className="pill dark sm" onClick={convidar}>Convidar amigo</button>
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>
          Sábado · {shortDate(sat)} · 9h
        </div>
        <h1 style={{ margin: "6px 0 0", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 42, lineHeight: 0.92, letterSpacing: -1.5 }}>
          ESCOLA<br />SABATINA
        </h1>
        <div style={{ fontSize: 13, fontWeight: 700, marginTop: 8 }}>Base Jovem · Comunidade 21</div>
      </div>

      <div className="px stack" style={{ paddingTop: 20 }}>
        <Link to="/licao" className="card sm">
          <div className="kicker">Lição {licao.number}</div>
          <div style={{ fontWeight: 800, fontSize: 16, marginTop: 2 }}>{licao.title}</div>
          <div className="small muted" style={{ marginTop: 4 }}>
            Você estudou {s.studyDone.length} de 6 dias · ver a lição
          </div>
        </Link>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="card sm">
            <div className="small muted" style={{ fontWeight: 600 }}>Quem dirige</div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>{licao.teacher}</div>
          </div>
          <div className="card sm">
            <div className="small muted" style={{ fontWeight: 600 }}>Onde</div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>{licao.room}</div>
          </div>
        </div>

        <section>
          <h2 className="h2" style={{ marginBottom: 8 }}>Perguntas pra discussão</h2>
          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.6, color: "var(--text-body)" }}>
            {licao.discussion.map((q, i) => <li key={i}>{q}</li>)}
          </ol>
        </section>

        <section>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="h2">Quem vai</h2>
            <span className="muted" style={{ fontSize: 13 }}>{going} confirmados</span>
          </div>
          {going === 0 ? (
            <p className="muted small" style={{ margin: "8px 0 0" }}>Ninguém confirmou ainda. Seja o primeiro!</p>
          ) : (
            <div className="faces" style={{ marginTop: 10 }}>
              {s.classGoing && <Avatar ini="EU" color={s.user.avatarColor} image={s.user.avatarImage} label="Você" />}
              {CORES.slice(0, Math.min(5, going - (s.classGoing ? 1 : 0))).map((c) => <Avatar key={c} ini="" color={c} />)}
              {going > 6 && <Avatar ini={`+${going - 6}`} color="#F2EAD9" fontSize={12} />}
            </div>
          )}
        </section>

        <div className="card dashed row" style={{ gap: 12 }}>
          <QrCode size={28} color="var(--lime)" aria-hidden="true" />
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 14 }}>Presença na classe</div>
            <div className="small muted">
              {s.user.saturdays} sábados seguidos. Leia o QR na sala e conte mais um.
            </div>
          </div>
          <button
            type="button"
            className={`pill sm ${checkedToday ? "surface" : "lime"}`}
            disabled={checkedToday}
            onClick={() => attempt(async () => (await checkinClass()) && toast("Presença marcada! +1 sábado"))}
          >
            {checkedToday ? "Presente" : "Marcar presença"}
          </button>
        </div>
      </div>

      <div className="cta-bar">
        <button type="button" className={`cta${s.classGoing ? " done" : ""}`} aria-pressed={s.classGoing} onClick={() => attempt(toggleClassGoing)}>
          {s.classGoing ? "Te vejo no sábado!" : "Vou estar na classe"}
        </button>
      </div>
    </main>
  );
}
