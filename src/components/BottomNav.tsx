import { NavLink } from "react-router-dom";
import { BookOpen, CalendarDays, House, Plus, UserRound } from "lucide-react";

const item = ({ isActive }: { isActive: boolean }) => `nav-item${isActive ? " active" : ""}`;

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      <NavLink to="/" end className={item}>
        <House size={24} aria-hidden="true" />Início
      </NavLink>
      <NavLink to="/agenda" className={item}>
        <CalendarDays size={24} aria-hidden="true" />Agenda
      </NavLink>
      <NavLink to="/novo" className="nav-plus" aria-label="Criar post">
        <Plus size={26} strokeWidth={2.5} aria-hidden="true" />
      </NavLink>
      <NavLink to="/licao" className={item}>
        <BookOpen size={24} aria-hidden="true" />Lição
      </NavLink>
      <NavLink to="/perfil" className={item}>
        <UserRound size={24} aria-hidden="true" />Perfil
      </NavLink>
    </nav>
  );
}
