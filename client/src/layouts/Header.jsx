import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Menu } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/formatters';

const ROUTE_TITLES = [
  { prefix: '/dashboard', title: 'Dashboard', subtitle: 'Real-time reliability overview' },
  { prefix: '/services/', title: 'Service Details', subtitle: 'Health probes, metrics & history' },
  { prefix: '/services', title: 'Service Registry', subtitle: 'Monitor registered HTTP endpoints' },
  { prefix: '/alerts', title: 'Alert Management', subtitle: 'Deduplicated monitoring alerts' },
  { prefix: '/incidents/', title: 'Incident Details', subtitle: 'Investigate, assign & verify recovery' },
  { prefix: '/incidents', title: 'Incidents', subtitle: 'Track and resolve active incidents' },
  { prefix: '/analytics', title: 'Analytics & Reports', subtitle: 'MTTA, MTTR, uptime & workload' },
  { prefix: '/runbooks', title: 'Runbooks', subtitle: 'Standard troubleshooting playbooks' },
  { prefix: '/postmortems', title: 'Postmortems', subtitle: 'Root cause reviews & lessons learned' },
  { prefix: '/team', title: 'Team Management', subtitle: 'Engineers, skills & availability' },
  { prefix: '/settings', title: 'Settings', subtitle: 'Profile & local demo controls' },
];

export default function Header({ onOpenSidebar }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef(null);

  const meta = ROUTE_TITLES.find((r) => location.pathname.startsWith(r.prefix)) || {
    title: 'OpsPilot',
    subtitle: 'Detect problems. Assign engineers. Restore services.',
  };

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.data || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // silent refresh failure
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleOpenNotification = async (notif) => {
    if (!notif.read) {
      try {
        await api.patch(`/notifications/${notif._id}/read`);
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, read: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    if (notif.incident?._id) {
      navigate(`/incidents/${notif.incident._id}`);
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-slate-900">{meta.title}</h1>
          <p className="hidden text-xs text-slate-500 sm:block">{meta.subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => {
              const next = !notifOpen;
              setNotifOpen(next);
              if (next) fetchNotifications();
            }}
            className="relative rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg sm:w-96">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="text-xs font-semibold text-slate-900">
                  Notifications {unreadCount > 0 && `(${unreadCount} unread)`}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-600 hover:text-brand-700"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-500">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n._id}
                      type="button"
                      onClick={() => handleOpenNotification(n)}
                      className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                        !n.read ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
            {(user?.name || 'U').slice(0, 1).toUpperCase()}
          </div>
          <div className="leading-tight">
            <p className="text-xs font-medium text-slate-900">{user?.name}</p>
            <p className="text-[11px] capitalize text-slate-500">{user?.jobTitle || user?.role}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
