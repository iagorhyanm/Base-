import { NavLink } from "react-router-dom";
import { BookOpen, CalendarDays, House, Plus, UserRound } from "lucide-react";

const item = ({ isActive }: { isActive: boolean }) => `nav-item${isActive ? " active" : ""}`;

/** Menu de baixo flutuante: o item ativo vira uma pílula lime com ícone e nome. */
export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      <NavLink to="/" end className={item}>
        <House size={20} strokeWidth={2.2} aria-hidden="true" />Início
      </NavLink>
      <NavLink to="/agenda" className={item}>
        <CalendarDays size={20} strokeWidth={2.2} aria-hidden="true" />Agenda
      </NavLink>
      <NavLink to="/novo" className="nav-plus" aria-label="Criar post">
        <Plus size={26} strokeWidth={2.6} aria-hidden="true" />
      </NavLink>
      <NavLink to="/licao" className={item}>
        <BookOpen size={20} strokeWidth={2.2} aria-hidden="true" />Lição
      </NavLink>
      <NavLink to="/perfil" className={item}>
        <UserRound size={20} strokeWidth={2.2} aria-hidden="true" />Perfil
      </NavLink>
    </nav>
  );
}
