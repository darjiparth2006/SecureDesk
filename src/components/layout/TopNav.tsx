import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  ChevronRight,
  CircleDot,
  Database,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import {
  DEMO_ADMIN_USER,
  DEMO_ASSETS,
  DEMO_EMPLOYEES,
  DEMO_NOTIFICATIONS,
  DEMO_TICKETS,
} from '../../data/demoData';
import type { AuthUser } from '../../services/authApi';
import {
  fetchNotificationsApi,
  fetchUnreadCountApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationItem,
} from '../../services/notificationsApi';
import type { DbHealthResponse } from '../../types/helpdesk';
import { formatRelativeTime } from '../../utils/formatters';
import { Avatar } from '../common/Avatar';

interface TopNavProps {
  onOpenMobileMenu: () => void;
  dbHealth: DbHealthResponse | null;
  isAuthenticated: boolean;
  user: AuthUser | null;
  onAuthAction: () => void;
}

interface RouteMeta {
  title: string;
  breadcrumb: string[];
}

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === '/') return { title: 'Overview', breadcrumb: ['SecureDesk', 'Overview'] };
  if (pathname.startsWith('/tickets/')) {
    const id = pathname.split('/')[2] ?? 'Detail';
    return { title: `Ticket ${id}`, breadcrumb: ['SecureDesk', 'Tickets', id] };
  }
  if (pathname === '/tickets') return { title: 'Tickets', breadcrumb: ['SecureDesk', 'Tickets'] };
  if (pathname === '/assets') return { title: 'Assets', breadcrumb: ['SecureDesk', 'Assets'] };
  if (pathname === '/employees')
    return { title: 'Employees', breadcrumb: ['SecureDesk', 'Employees'] };
  if (pathname === '/technicians')
    return { title: 'Technicians', breadcrumb: ['SecureDesk', 'Technicians'] };
  if (pathname === '/reports')
    return { title: 'Reports & Analytics', breadcrumb: ['SecureDesk', 'Reports & Analytics'] };
  if (pathname === '/activity')
    return { title: 'Activity Logs', breadcrumb: ['SecureDesk', 'Activity Logs'] };
  if (pathname === '/settings')
    return { title: 'Settings', breadcrumb: ['SecureDesk', 'Settings'] };
  return { title: 'SecureDesk', breadcrumb: ['SecureDesk'] };
}

export function TopNav({
  onOpenMobileMenu,
  dbHealth,
  isAuthenticated,
  user,
  onAuthAction,
}: TopNavProps) {
  const { token } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const queryClient = useQueryClient();
  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);

  const displayName = user?.fullName ?? `${DEMO_ADMIN_USER.fullName} (Demo)`;
  const displayEmail = user?.email ?? DEMO_ADMIN_USER.email;
  const displayRole = user?.roleName ?? 'Preview Account';
  const displayAvatar = user ? user.avatarUrl ?? undefined : DEMO_ADMIN_USER.avatarUrl;

  const location = useLocation();
  const navigate = useNavigate();
  const meta = getRouteMeta(location.pathname);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'unread'>('all');
  const [demoReadIds, setDemoReadIds] = useState<string[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchFocused(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCountQuery = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => {
      const res = await fetchUnreadCountApi(token);
      if (!res.ok) throw new Error(res.message);
      return res.data.unreadCount;
    },
    enabled: isLiveMode,
    refetchInterval: 45_000,
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list', notifTab],
    queryFn: async () => {
      const res = await fetchNotificationsApi(token, {
        unreadOnly: notifTab === 'unread',
        limit: 15,
      });
      if (!res.ok) throw new Error(res.message);
      return res.data;
    },
    enabled: Boolean(isLiveMode && notifOpen),
  });

  const demoNotifications: NotificationItem[] = useMemo(
    () =>
      DEMO_NOTIFICATIONS.map((n) => ({
        ...n,
        isRead: n.isRead || demoReadIds.includes(n.id),
      })),
    [demoReadIds]
  );

  const visibleNotifications: NotificationItem[] = isLiveMode
    ? notificationsQuery.data?.items ?? []
    : notifTab === 'unread'
      ? demoNotifications.filter((n) => !n.isRead)
      : demoNotifications;

  const unreadCount = isLiveMode
    ? unreadCountQuery.data ?? notificationsQuery.data?.unreadCount ?? 0
    : demoNotifications.filter((n) => !n.isRead).length;

  const handleMarkRead = async (item: NotificationItem) => {
    if (!item.isRead) {
      if (isLiveMode) {
        const res = await markNotificationReadApi(token, item.id);
        if (res.ok) {
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        }
      } else {
        setDemoReadIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
      }
    }
    if (item.relatedEntityType === 'Ticket' && item.relatedEntityId) {
      setNotifOpen(false);
      navigate(`/tickets/${item.relatedEntityId}`);
    }
  };

  const handleMarkAllRead = async () => {
    if (isLiveMode) {
      const res = await markAllNotificationsReadApi(token);
      if (res.ok) {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }
    } else {
      setDemoReadIds(DEMO_NOTIFICATIONS.map((n) => n.id));
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const ticketHits = DEMO_TICKETS.filter(
      (t) =>
        t.ticketNumber.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q)
    )
      .slice(0, 3)
      .map((t) => ({
        id: t.id,
        label: `${t.ticketNumber} · ${t.subject}`,
        sub: `Ticket · ${t.requesterName}`,
        to: `/tickets/${t.ticketNumber}`,
      }));

    const assetHits = DEMO_ASSETS.filter(
      (a) =>
        a.assetTag.toLowerCase().includes(q) ||
        a.deviceName.toLowerCase().includes(q) ||
        (a.assignedEmployee ?? '').toLowerCase().includes(q)
    )
      .slice(0, 3)
      .map((a) => ({
        id: a.id,
        label: `${a.assetTag} · ${a.deviceName}`,
        sub: `Asset · ${a.assignedEmployee ?? 'Unassigned'}`,
        to: '/assets',
      }));

    const employeeHits = DEMO_EMPLOYEES.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    )
      .slice(0, 2)
      .map((e) => ({
        id: e.id,
        label: `${e.fullName} (${e.employeeCode})`,
        sub: `Employee · ${e.department}`,
        to: '/employees',
      }));

    return [...ticketHits, ...assetHits, ...employeeHits];
  }, [searchQuery]);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-4 sm:px-6 shrink-0">
      {/* Left: Mobile drawer trigger + Title & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <nav
            className="hidden sm:flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"
            aria-label="Breadcrumb"
          >
            {meta.breadcrumb.map((crumb, idx) => (
              <span key={crumb} className="inline-flex items-center gap-1 whitespace-nowrap">
                {idx > 0 ? (
                  <ChevronRight className="h-3 w-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                ) : null}
                <span
                  className={
                    idx === meta.breadcrumb.length - 1
                      ? 'text-slate-700 dark:text-slate-200 font-medium'
                      : ''
                  }
                >
                  {crumb}
                </span>
              </span>
            ))}
          </nav>
          <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
            {meta.title}
          </h1>
        </div>
      </div>

      {/* Right: Search + Theme Toggle + Notifications + Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden md:block w-64 lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search tickets, assets, staff..."
            aria-label="Global search"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-900"
          />
          {searchFocused && searchQuery.trim().length > 0 ? (
            <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-1.5 shadow-lg z-40">
              {searchResults.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          setSearchQuery('');
                          navigate(item.to);
                        }}
                        className="w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.sub}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                  No demo records match &ldquo;{searchQuery}&rdquo;.
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {/* Notifications Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label={
              unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
            }
            aria-expanded={notifOpen}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 ? (
              <span
                className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white tabular-nums"
                aria-hidden="true"
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            ) : null}
          </button>

          {notifOpen ? (
            <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-lg z-40">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {isLiveMode ? 'Notifications' : 'Notifications (Demo)'}
                </span>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                ) : (
                  <Link
                    to="/settings"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    SLA settings
                  </Link>
                )}
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 border-b border-slate-100 dark:border-slate-800 px-3 py-2 bg-slate-50/50 dark:bg-slate-800/40">
                <button
                  type="button"
                  onClick={() => setNotifTab('all')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    notifTab === 'all'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setNotifTab('unread')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors tabular-nums ${
                    notifTab === 'unread'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  Unread ({unreadCount})
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {!dbHealth?.connected ? (
                  <div className="px-4 py-2.5 bg-amber-50/60 dark:bg-amber-950/30">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      <Database className="h-3.5 w-3.5 shrink-0" />
                      <span>Preview alerts · PostgreSQL not configured</span>
                    </div>
                  </div>
                ) : null}

                {isLiveMode && notificationsQuery.isLoading ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Loading notifications...
                  </div>
                ) : visibleNotifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {notifTab === 'unread'
                      ? 'All caught up — no unread notifications.'
                      : 'No notifications yet.'}
                  </div>
                ) : (
                  visibleNotifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleMarkRead(item)}
                      className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                        item.isRead
                          ? 'bg-white dark:bg-slate-900'
                          : 'bg-blue-50/35 dark:bg-blue-950/25'
                      }`}
                    >
                      <span className="mt-0.5 shrink-0">
                        {item.type === 'SLA_WARNING' ? (
                          <AlertTriangle
                            className="h-4 w-4 text-amber-600 dark:text-amber-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <CircleDot
                            className={`h-4 w-4 ${
                              item.isRead
                                ? 'text-slate-300 dark:text-slate-600'
                                : 'text-blue-600 dark:text-blue-400'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs leading-snug ${
                              item.isRead
                                ? 'font-medium text-slate-700 dark:text-slate-300'
                                : 'font-semibold text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.title}
                          </p>
                          {!item.isRead ? (
                            <span
                              className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                              aria-label="Unread"
                            />
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                          {item.message}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-4 py-2.5 text-[11px]">
                <Link
                  to="/settings"
                  onClick={() => setNotifOpen(false)}
                  className="font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  Configure SLA Policies
                </Link>
                <Link
                  to="/activity"
                  onClick={() => setNotifOpen(false)}
                  className="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  View Activity Logs
                </Link>
              </div>
            </div>
          ) : null}
        </div>

        {/* Profile Menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 py-1 pl-1.5 pr-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/80"
            aria-expanded={profileOpen}
            aria-label="User profile menu"
          >
            <Avatar name={displayName} src={displayAvatar} size="sm" />
            <div className="hidden sm:block text-left">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight whitespace-nowrap">
                {displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
                {displayRole}
              </p>
            </div>
          </button>

          {profileOpen ? (
            <div className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 py-1.5 shadow-lg z-40">
              <div className="border-b border-slate-100 dark:border-slate-800 px-4 py-2.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {displayEmail}
                </p>
              </div>
              <Link
                to="/settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                Workspace &amp; DB Settings
              </Link>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onAuthAction();
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <UserCheck className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                {isAuthenticated ? 'Sign Out' : 'Sign In / Register'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
