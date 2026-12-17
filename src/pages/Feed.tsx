import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { IconeAdmin } from "../components/IconeAdmin";
import { Bell, Gamepad2, MessageCircle, QrCode, Radio } from "lucide-react";
import { getFeed, markStorySeen, useAppState, useCoordinator } from "../data/store";
import { licao } from "../data/licao";
import { PostCard } from "../components/PostCard";
import { LiveCard } from "../components/LiveCard";
import { StoryViewer } from "../components/StoryViewer";
import { attempt } from "../components/Toast";

type OpenStory = { title: string; text: string; bg: string; href?: string };

export default function Feed() {
  const s = useAppState();
  const coord = useCoordinator();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [story, setStory] = useState<OpenStory | null>(null);
  const closeStory = useCallback(() => setStory(null), []);
  const unread = s.notifications.some((n) => !n.read);
  const live = s.live?.status === "live" ? s.live : null;

  useEffect(() => {
    if (hash.startsWith("#post-")) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  const liveCard = live && (
    <div className="px" style={{ marginBottom: 18 }}>
      <LiveCard key={live.id} moment={live} />
    </div>
  );

  const hoje = new Date().getDay();
  const ola = hoje === 6 ? "Bom sábado" : "Olá";
  const estudados = s.studyDone.length;
  const root = s.rootActive;

  return (
    <main className="page with-nav" style={{ paddingTop: 18 }}>
      <header className="row feed-head" style={{ gap: 10, padding: "0 18px 14px" }}>
        <div className="grow">
          <div style={{ fontSize: 14, fontWeight: 500, color: "var(--muted)" }} className="ellipsis">{ola}, {s.user.name.split(" ")[0]}</div>
          <h1 style={{ margin: 0, fontWeight: 900, fontSize: 34, lineHeight: 1, letterSpacing: -1.5 }}>
            BASE<span style={{ color: "var(--lime)" }}>.</span>
          </h1>
        </div>
        {coord && (
          <Link to="/ao-vivo" className="icon-btn" aria-label="Painel ao vivo" style={{ color: live ? "var(--live)" : "var(--lime)" }}>
            <Radio size={22} aria-hidden="true" />
          </Link>
        )}
        <Link to="/grupos" className="icon-btn" aria-label="Grupos">
          <MessageCircle size={22} aria-hidden="true" />
        </Link>
        {s.user.cargo !== "jovem" && (
          <Link to="/admin" className="icon-btn pr" aria-label="Administração" style={{ color: "var(--lime)", borderColor: "var(--lime)" }}>
            <IconeAdmin />
          </Link>
        )}
        <Link to="/notificacoes" className="icon-btn" aria-label={unread ? "Notificações, há novas" : "Notificações"}>
          <Bell size={22} aria-hidden="true" />
          {unread && <span className="dot" aria-hidden="true" />}
        </Link>
      </header>

      {live?.pinTop && liveCard}

      <div className="stories" role="list" aria-label="Stories">
        <div role="listitem">
          <button
            type="button"
            className="story"
            onClick={() =>
              s.myStory
                ? setStory({ title: "SEU STORY", text: s.myStory.text, bg: "var(--text)" })
                : navigate("/novo")
            }
            aria-label={s.myStory ? "Ver seu story" : "Criar seu story"}
          >
            <span className={`story-ring${s.myStory ? "" : " seen"}`}>
              <span style={{ background: s.myStory ? "var(--cream)" : "var(--surface)", color: s.myStory ? "var(--on-color)" : "var(--lime)" }}>{s.myStory ? "EU" : "+"}</span>
            </span>
            Você
          </button>
        </div>
        {s.stories.map((st) => (
          <div role="listitem" key={st.id}>
            <button
              type="button"
              className="story"
              aria-label={`Story: ${st.label}${st.seen ? "" : ", novo"}`}
              onClick={() => {
                setStory({ title: st.title, text: st.text, bg: st.bg, href: st.href });
                if (!st.seen) attempt(() => markStorySeen(st.id));
              }}
            >
              <span className={`story-ring${st.seen ? " seen" : ""}`}>
                <span style={{ background: st.bg }}>{st.ini}</span>
              </span>
              {st.label}
            </button>
          </div>
        ))}
      </div>

      <div className="grid2 px" style={{ marginBottom: 22 }}>
        <Link to="/sabado" className="blk lime pr" style={{ gridColumn: "span 2", minHeight: 168 }}>
          <svg className="blk-shape" aria-hidden="true" width="190" height="190" viewBox="0 0 100 100" style={{ right: -40, bottom: -50 }}>
            <circle cx="50" cy="50" r="48" fill="none" stroke="#07110B" strokeWidth="10" />
            <circle cx="50" cy="50" r="22" fill="#07110B" />
          </svg>
          <span className="blk-chip">Sábado · 9h</span>
          <span style={{ flex: 1, minHeight: 14 }} />
          <span className="blk-title">Escola<br />Sabatina</span>
          <span className="row" style={{ justifyContent: "space-between", marginTop: 8, position: "relative" }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Lição {licao.number}{s.classGoingCount ? ` · ${s.classGoingCount} confirmados` : ""}</span>
            <span className="blk-btn">{s.classGoing ? "Vou estar lá" : "Vou"}</span>
          </span>
        </Link>
        <Link to="/licao" className="blk coral pr" style={{ minHeight: 150, padding: 16, gap: 6 }}>
          <span
            aria-hidden="true"
            style={{ width: 54, height: 54, borderRadius: 27, background: `conic-gradient(#07110B 0 ${(estudados / 6) * 100}%, rgba(7,17,11,.18) 0)`, display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <span style={{ width: 40, height: 40, borderRadius: 20, background: "var(--coral)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 14 }}>{estudados}/6</span>
          </span>
          <span style={{ flex: 1 }} />
          <span style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.1 }}>Lição de hoje</span>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{s.user.studyStreak === 1 ? "1 dia seguido" : `${s.user.studyStreak} dias seguidos`}</span>
        </Link>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Link to="/checkin" className="blk sky pr" style={{ flex: 1, borderRadius: 24, padding: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <QrCode size={26} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span style={{ fontWeight: 800, fontSize: 15 }}>Check-in</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>ganhe pontos</span>
            </span>
          </Link>
          <Link to="/root/entrar" className="blk violet pr" style={{ flex: 1, borderRadius: 24, padding: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Gamepad2 size={26} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span style={{ fontWeight: 800, fontSize: 15 }}>Base Root</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{root ? "sala aberta" : "quiz no sábado"}</span>
            </span>
          </Link>
        </div>
      </div>

      {live && !live.pinTop && liveCard}

      <div className="sec-head px" style={{ marginBottom: 12 }}>
        <h2>Da galera</h2>
        <Link to="/novo">Postar</Link>
      </div>

      {getFeed(s).map((p) => (
        <PostCard key={p.id} post={p} />
      ))}

      {story && <StoryViewer {...story} onClose={closeStory} />}
    </main>
  );
}
