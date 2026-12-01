import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, MessageCircle, QrCode, Radio } from "lucide-react";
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
    <div className="px" style={{ marginBottom: 16 }}>
      <LiveCard key={live.id} moment={live} />
    </div>
  );

  return (
    <main className="page with-nav">
      <header className="row" style={{ justifyContent: "space-between", padding: "20px 20px 12px" }}>
        <h1 className="row" style={{ margin: 0, gap: 6, alignItems: "baseline" }}>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 30, letterSpacing: -1 }}>BASE</span>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 700, fontSize: 13, color: "var(--lime)" }}>21</span>
        </h1>
        <div className="row" style={{ gap: 8 }}>
          {coord && (
            <Link to="/ao-vivo" className="icon-btn" aria-label="Painel ao vivo" style={{ color: live ? "var(--live)" : "var(--lime)" }}>
              <Radio size={22} aria-hidden="true" />
            </Link>
          )}
          <Link to="/checkin" className="icon-btn" aria-label="Fazer check-in">
            <QrCode size={22} aria-hidden="true" />
          </Link>
          <Link to="/notificacoes" className="icon-btn" aria-label={unread ? "Notificações, há novas" : "Notificações"}>
            <Bell size={22} aria-hidden="true" />
            {unread && <span className="dot" aria-hidden="true" />}
          </Link>
          <Link to="/grupos" className="icon-btn" aria-label="Grupos">
            <MessageCircle size={22} aria-hidden="true" />
          </Link>
        </div>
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
              <span style={{ background: "var(--text)" }}>{s.myStory ? "EU" : "+"}</span>
            </span>
            Seu story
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

      <div className="card lime row" style={{ margin: "0 20px 16px", gap: 14 }}>
        <div className="grow">
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>Sábado · 9h</div>
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 22, lineHeight: 1.05, marginTop: 4 }}>ESCOLA SABATINA</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>Lição {licao.number} · classe da Base</div>
        </div>
        <Link to="/sabado" className="pill dark">{s.classGoing ? "Vou estar lá" : "Vou!"}</Link>
      </div>

      {live && !live.pinTop && liveCard}

      {getFeed(s).map((p) => (
        <PostCard key={p.id} post={p} />
      ))}

      {story && <StoryViewer {...story} onClose={closeStory} />}
    </main>
  );
}
