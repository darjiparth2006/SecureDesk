import {
  Activity,
  BarChart3,
  Laptop,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Ticket,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { DEMO_ADMIN_USER } from '../../data/demoData';
import type { AuthUser } from '../../services/authApi';
import { Avatar } from '../common/Avatar';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isAuthenticated: boolean;
  user: AuthUser | null;
  onAuthAction: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/tickets', label: 'Tickets', icon: Ticket, end: false },
  { to: '/assets', label: 'Assets', icon: Laptop, end: false },
  { to: '/employees', label: 'Employees', icon: Users, end: false },
  { to: '/technicians', label: 'Technicians', icon: Wrench, end: false },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, end: false },
  { to: '/activity', label: 'Activity Logs', icon: Activity, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

export function Sidebar({
  mobileOpen,
  onCloseMobile,
  isAuthenticated,
  user,
  onAuthAction,
}: SidebarProps) {
  const displayName = user?.fullName ?? `${DEMO_ADMIN_USER.fullName} (Demo)`;
  const displayRole = user?.roleName ?? 'Preview Account';
  const displayAvatar = user ? user.avatarUrl ?? undefined : DEMO_ADMIN_USER.avatarUrl;

  const sidebarBody = (
    <div className="flex h-full w-64 flex-col bg-[#0B1528] text-slate-200 border-r border-slate-800/80">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-white truncate">
              SecureDesk
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              IT Management Platform
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/75 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="border-t border-slate-800/80 p-3.5 shrink-0">
        <div className="flex items-center gap-3 rounded-lg bg-slate-900/70 px-3 py-2.5 border border-slate-800">
          <Avatar
            name={displayName}
            src={displayAvatar}
            size="sm"
            darkSurface
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{displayName}</p>
            <p className="text-[11px] text-slate-400 truncate">{displayRole}</p>
          </div>
          <button
            type="button"
            onClick={onAuthAction}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            title={isAuthenticated ? 'Sign out' : 'Sign in'}
            aria-label={isAuthenticated ? 'Sign out' : 'Sign in'}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:shrink-0">{sidebarBody}</aside>

      {/* Mobile / Tablet overlay drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{sidebarBody}</aside>
        </div>
      ) : null}
    </>
  );
}
