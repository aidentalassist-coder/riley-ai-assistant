import { NavLink } from 'react-router-dom';
import { Home, MessageSquare, Phone, Clock, Settings } from 'lucide-react';
import clsx from 'clsx';

export default function BottomNav() {
  return (
    <nav className="bottom-nav">
      <NavLink to="/home" className={({ isActive }) => clsx('nav-item', isActive && 'active')}>
        <Home size={24} />
        <span>Home</span>
      </NavLink>
      <NavLink to="/chat" className={({ isActive }) => clsx('nav-item', isActive && 'active')}>
        <MessageSquare size={24} />
        <span>Chat</span>
      </NavLink>
      <NavLink to="/call" className={({ isActive }) => clsx('nav-item', isActive && 'active')}>
        <Phone size={24} />
        <span>Call</span>
      </NavLink>
      <NavLink to="/history" className={({ isActive }) => clsx('nav-item', isActive && 'active')}>
        <Clock size={24} />
        <span>History</span>
      </NavLink>
      <NavLink to="/settings" className={({ isActive }) => clsx('nav-item', isActive && 'active')}>
        <Settings size={24} />
        <span>Settings</span>
      </NavLink>
    </nav>
  );
}
