import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, LayoutDashboard, Moon, Sun, Wifi, WifiOff, MessageSquare } from 'lucide-react';
import ComplaintsTable from './ComplaintsTable';
import ComplaintDetails from './ComplaintDetails';
import { wsClient } from '../lib/websocket';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

// ─── Types ────────────────────────────────────────────────────────────────────

type Notification = {
  id: string;
  sender: string;
  message: string;
  timestamp: string;
  read: boolean;
};

// ─── Hooks ────────────────────────────────────────────────────────────────────

function useDarkMode() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  return [isDark, setIsDark] as const;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ConnectionBadge({ connected }: { connected: boolean }) {
  return (
    <div
      className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-all border
        ${connected
          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
          : 'bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border-red-200 dark:border-red-500/20'
        }`}
    >
      {connected
        ? <><Wifi size={11} /><span>Live</span></>
        : <><WifiOff size={11} /><span>Disconnected</span></>
      }
    </div>
  );
}

function NotificationItem({ n }: { n: Notification }) {
  return (
    <div className={`px-4 py-3 transition-colors ${!n.read ? 'bg-orange-50/60 dark:bg-orange-500/5' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'}`}>
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          {!n.read && (
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0 mt-0.5" />
          )}
          <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
            {n.sender}
          </span>
        </div>
        <span className="text-xs text-neutral-400 dark:text-neutral-500 shrink-0 tabular-nums">
          {formatDistanceToNow(new Date(n.timestamp), { addSuffix: true })}
        </span>
      </div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 pl-3">
        {n.message}
      </p>
    </div>
  );
}

function NotificationsPanel({
  notifications,
  onMarkAllRead,
  onClose,
}: {
  notifications: Notification[];
  onMarkAllRead: () => void;
  onClose: () => void;
}) {
  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-neutral-900 rounded-xl shadow-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden z-50">
      {/* Panel header */}
      <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Notifications</h3>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300">
              {unreadCount}
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            onClick={onMarkAllRead}
            className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 transition-colors"
          >
            Mark all read
          </button>
        )}
      </div>

      {/* Panel body */}
      <div className="max-h-[360px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <MessageSquare size={20} className="text-neutral-300 dark:text-neutral-600" />
            <p className="text-sm text-neutral-400 dark:text-neutral-500">No notifications yet</p>
          </div>
        ) : (
          notifications.map(n => <NotificationItem key={n.id} n={n} />)
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function Dashboard() {
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [isDark, setIsDark] = useDarkMode();
  const notifRef = useRef<HTMLDivElement>(null);

  const triggerRefresh = useCallback(() => setRefreshTrigger(prev => prev + 1), []);

  // Close notification panel on outside click
  useEffect(() => {
    if (!showNotifications) return;
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showNotifications]);

  // WebSocket
  useEffect(() => {
    wsClient.connect();
    setWsConnected(true);

    const unsubscribe = wsClient.subscribe((data) => {
      if (data.event === 'new_message') {
        const preview = data.message?.length > 60
          ? data.message.substring(0, 60) + '…'
          : data.message;

        toast.info(`New message from ${data.sender}`, { description: preview });

        setNotifications(prev => [{
          id: Date.now().toString(),
          sender: data.sender,
          message: data.message,
          timestamp: data.timestamp || new Date().toISOString(),
          read: false,
        }, ...prev].slice(0, 50));
      }
      if (data.event === 'complaint saved') {
      
          toast.info(`Complaint Saved For ${data.sender}`);

          setNotifications(prev => [{
            id: Date.now().toString(),
            sender: data.sender,
            message: data.message,
            timestamp: data.timestamp || new Date().toISOString(),
            read: false,
          }, ...prev].slice(0, 50));
          
          triggerRefresh();
          
          }

      if (data.event === 'disconnected') setWsConnected(false);
      if (data.event === 'connected')    setWsConnected(true);
    });

    return () => {
      unsubscribe();
      wsClient.disconnect();
      setWsConnected(false);
    };
  }, [triggerRefresh]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setShowNotifications(false);
  }, []);

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col transition-colors duration-200">

      {/* ── Header ── */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">

          {/* Logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center shadow-sm">
              <LayoutDashboard size={16} className="text-white" />
            </div>
            <span className="text-base font-bold text-neutral-900 dark:text-white tracking-tight">
              FFP <span className="text-orange-500">MERL</span>
            </span>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2">
            <ConnectionBadge connected={wsConnected} />

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setShowNotifications(v => !v)}
                className="relative p-2 rounded-lg text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all"
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-orange-500 rounded-full border-2 border-white dark:border-neutral-900" />
                )}
              </button>
              {showNotifications && (
                <NotificationsPanel
                  notifications={notifications}
                  onMarkAllRead={markAllRead}
                  onClose={() => setShowNotifications(false)}
                />
              )}
            </div>

            {/* Dark mode toggle */}
            <button
              onClick={() => setIsDark(v => !v)}
              className="p-2 rounded-lg text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all"
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* ── Main ── */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-neutral-900 dark:text-white tracking-tight">
              Complaints Dashboard
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
              Review, filter, and manage incoming complaints in real time.
            </p>
          </div>

          <ComplaintsTable
            onViewDetails={setSelectedComplaintId}
            refreshTrigger={refreshTrigger}
          />
        </div>
      </main>

      {/* ── Modal ── */}
      {selectedComplaintId && (
        <ComplaintDetails
          id={selectedComplaintId}
          onClose={() => setSelectedComplaintId(null)}
          onHandback={triggerRefresh}
        />
      )}
    </div>
  );
}
