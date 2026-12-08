import { Link } from "react-router-dom";
import { BookOpen, CalendarDays, HandHeart, Heart, Radio, Trophy } from "lucide-react";
import type { Notification } from "../types";
import { markAllNotificationsRead, markNotificationRead, useAppState } from "../data/store";
import { BackButton } from "../components/BackButton";
import { attempt } from "../components/Toast";
import { clock, DIAS_CURTOS } from "../utils";

const ICONES = { agenda: CalendarDays, oracao: HandHeart, amem: Heart, licao: BookOpen, aovivo: Radio, root: Trophy };

const isToday = (ts: number) => new Date(ts).toDateString() === new Date().toDateString();

export default function Notificacoes() {
  const s = useAppState();
  const sorted = [...s.notifications].sort((a, b) => b.createdAt - a.createdAt);
  const groups: { title: string; items: Notification[] }[] = [
    { title: "Hoje", items: sorted.filter((n) => isToday(n.createdAt)) },
    { title: "Essa semana", items: sorted.filter((n) => !isToday(n.createdAt)) },
  ].filter((g) => g.items.length);
  const unread = s.notifications.some((n) => !n.read);

  return (
    <main className="page">
      <header className="topbar" style={{ paddingBottom: 8 }}>
        <BackButton />
        <h1 className="title-l grow">Notificações</h1>
      </header>
      {unread && (
        <div className="px" style={{ textAlign: "right" }}>
          <button type="button" className="pill sm outline" onClick={() => attempt(markAllNotificationsRead)}>Marcar todas como lidas</button>
        </div>
      )}
      <div className="px">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="eyebrow" style={{ margin: "18px 4px 8px" }}>{g.title}</h2>
            <ul className="stack" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
              {g.items.map((n) => {
                const Icon = ICONES[n.icon];
                return (
                  <li key={n.id}>
                    <Link
                      to={n.href}
                      onClick={() => !n.read && attempt(() => markNotificationRead(n.id))}
                      className="row pr"
                      style={{
                        gap: 12, padding: 12, borderRadius: 22, textDecoration: "none", color: "var(--text)",
                        background: n.read ? "transparent" : "var(--surface)", border: `1px solid ${n.read ? "var(--surface-2)" : "var(--border)"}`,
                      }}
                    >
                      <span style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 14, background: n.color, color: n.icon === "aovivo" ? "var(--text)" : "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <span className="grow" style={{ fontSize: 14, lineHeight: 1.4 }}>
                        {!n.read && <span className="sr-only">Nova: </span>}
                        <b>{n.who}</b> {n.text}
                        <br />
                        <span className="small muted">{isToday(n.createdAt) ? clock(n.createdAt) : DIAS_CURTOS[new Date(n.createdAt).getDay()]}</span>
                      </span>
                      {!n.read && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: "var(--lime)", flexShrink: 0 }} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
