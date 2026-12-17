import { useCallback, useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  Bell, BookOpen, CalendarDays, CalendarHeart, HandHeart, House, LayoutDashboard, MapPin, MonitorPlay, MessageCircle, Music, Plus, QrCode, Radio, Star, Trophy, UserRound,
} from "lucide-react";
import { callServer, onCheckinChange, useAppState, useCoordinator } from "../data/store";
import { licao } from "../data/licao";
import { nextSaturday, shortDate } from "../utils";
import { Logo } from "./Logo";
import { IconeAdmin } from "./IconeAdmin";

const cls = ({ isActive }: { isActive: boolean }) => `side-item${isActive ? " active" : ""}`;

/**
 * Menu lateral do tablet e do computador (no celular fica a barra de baixo).
 * Tablet: só ícones com o nome pequeno. Computador: ícone e nome lado a lado.
 */
export function SideNav() {
  const s = useAppState();
  const coord = useCoordinator();
  const perms = s.user.perms;
  const unread = s.notifications.some((n) => !n.read);
  const live = s.live?.status === "live";

  return (
    <nav className="side-nav" aria-label="Navegação principal">
      <Link to="/" className="side-logo" aria-label="Base, início">
        <Logo label="" height="100%" />
      </Link>
      <Link to="/novo" className="side-new">
        <Plus size={22} strokeWidth={2.5} aria-hidden="true" />
        <span>Criar post</span>
      </Link>
      <div className="side-list">
        <NavLink to="/" end className={cls}><House size={22} aria-hidden="true" /><span>Início</span></NavLink>
        <NavLink to="/agenda" className={cls}><CalendarDays size={22} aria-hidden="true" /><span>Agenda</span></NavLink>
        <NavLink to="/licao" className={cls}><BookOpen size={22} aria-hidden="true" /><span>Lição</span></NavLink>
        <NavLink to="/sabado" className={cls}><CalendarHeart size={22} aria-hidden="true" /><span>Sábado</span></NavLink>
        <NavLink to="/checkin" end className={cls}><QrCode size={22} aria-hidden="true" /><span>Check-in</span></NavLink>
        <NavLink to="/pontos" className={cls}><Star size={22} aria-hidden="true" /><span>Pontos</span></NavLink>
        <NavLink to="/oracao" className={cls}><HandHeart size={22} aria-hidden="true" /><span>Oração</span></NavLink>
        <NavLink to="/grupos" className={cls}><MessageCircle size={22} aria-hidden="true" /><span>Grupos</span></NavLink>
        <NavLink to="/notificacoes" className={cls} aria-label={unread ? "Notificações, há novas" : undefined}>
          <span className="side-icon"><Bell size={22} aria-hidden="true" />{unread && <span className="dot" aria-hidden="true" />}</span>
          <span>Avisos</span>
        </NavLink>
        <NavLink to="/perfil" className={cls}><UserRound size={22} aria-hidden="true" /><span>Perfil</span></NavLink>
      </div>
      {(coord || s.user.cargo !== "jovem" || perms.includes("root") || perms.includes("checkin") || perms.includes("telao") || perms.some((p) => ["membros", "tags", "notificar", "limpeza"].includes(p))) && (
        <div className="side-list side-lead" aria-label="Liderança" role="group">
          <span className="side-title">Liderança</span>
          {s.user.cargo !== "jovem" && (
            <NavLink to="/admin" className={cls}><span className="side-icon" style={{ display: "inline-flex", width: 22, height: 22 }}><IconeAdmin /></span><span>Administração</span></NavLink>
          )}
          {coord && (
            <NavLink to="/ao-vivo" className={cls}>
              <Radio size={22} aria-hidden="true" color={live ? "var(--live)" : undefined} /><span>Ao vivo</span>
            </NavLink>
          )}
          {perms.includes("telao") && <NavLink to="/controle" className={cls}><MonitorPlay size={22} aria-hidden="true" /><span>Controle remoto</span></NavLink>}
          {perms.includes("telao") && <NavLink to="/lyrics" className={cls}><Music size={22} aria-hidden="true" /><span>Base Lyrics</span></NavLink>}
          {perms.includes("root") && <NavLink to="/root" className={cls}><Trophy size={22} aria-hidden="true" /><span>Base Root</span></NavLink>}
          {perms.includes("checkin") && <NavLink to="/checkin/admin" className={cls}><MapPin size={22} aria-hidden="true" /><span>QR Codes</span></NavLink>}
          {perms.some((p) => ["membros", "tags", "notificar", "limpeza"].includes(p)) && (
            <NavLink to="/direcao" className={cls}><LayoutDashboard size={22} aria-hidden="true" /><span>Direção</span></NavLink>
          )}
        </div>
      )}
    </nav>
  );
}

/** Coluna da direita no computador: pontos, check-in, sábado e lição. */
export function SideAside() {
  const [pts, setPts] = useState<{ quarterTotal: number; position: number } | null>(null);
  const load = useCallback(() => callServer<{ quarterTotal: number; position: number }>("myPoints").then(setPts).catch(() => undefined), []);
  useEffect(() => {
    load();
    return onCheckinChange(load);
  }, [load]);
  const sab = nextSaturday();

  return (
    <aside className="side-aside" aria-label="Resumo">
      <section className="aside-card" style={{ background: "var(--lime)", color: "var(--on-lime)" }}>
        <div className="eyebrow" style={{ color: "var(--on-lime)", opacity: 0.75 }}>Seus pontos no trimestre</div>
        <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 48, lineHeight: 1 }}>{pts ? pts.quarterTotal.toLocaleString("pt-BR") : "..."}</div>
        {pts && pts.quarterTotal > 0 && <div style={{ fontWeight: 700 }}>{pts.position}º lugar na Base</div>}
        <div className="row" style={{ gap: 8, marginTop: 6 }}>
          <Link to="/checkin" className="pill sm dark"><QrCode size={16} aria-hidden="true" /> Check-in</Link>
          <Link to="/pontos" className="pill sm outline-dark">Histórico</Link>
        </div>
      </section>
      <Link to="/sabado" className="aside-card aside-link">
        <div className="eyebrow">Próximo sábado</div>
        <div className="h2">Escola Sabatina · {shortDate(sab)}</div>
        <div className="muted small">Confirme presença e chame alguém.</div>
      </Link>
      <Link to="/licao" className="aside-card aside-link">
        <div className="eyebrow">Lição da semana</div>
        <div className="h2">{licao.title}</div>
        <div className="muted small">Estudo de hoje e verso para memorizar.</div>
      </Link>
    </aside>
  );
}
