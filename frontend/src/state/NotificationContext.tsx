import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';

export interface NotificationCounts {
  unreadInstructor: number;  // unread admin → student messages
  unreadPrivate: number;     // unread private chat messages
  pendingRequests: number;   // pending private chat requests
  total: number;
}

interface NotificationContextValue {
  counts: NotificationCounts;
  refresh: () => void;
}

const ZERO: NotificationCounts = { unreadInstructor: 0, unreadPrivate: 0, pendingRequests: 0, total: 0 };

const NotificationContext = createContext<NotificationContextValue>({
  counts: ZERO,
  refresh: () => {},
});

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const [counts, setCounts] = useState<NotificationCounts>(ZERO);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const fetchCounts = useCallback(async () => {
    const t = tokenRef.current;
    if (!t || !user || user.role === 'admin') {
      setCounts(ZERO);
      return;
    }

    const headers = { Authorization: `Bearer ${t}` };

    try {
      const [inboxRes, reqRes, unreadRes] = await Promise.all([
        fetch('/api/inbox', { headers }),
        fetch('/api/private-messages/requests', { headers }),
        fetch('/api/private-messages/unread-count', { headers }),
      ]);

      const [inboxData, reqData, unreadData] = await Promise.all([
        inboxRes.ok ? inboxRes.json() : { messages: [] },
        reqRes.ok ? reqRes.json() : { incoming: [] },
        unreadRes.ok ? unreadRes.json() : { count: 0 },
      ]) as [
        { messages: { isRead: boolean }[] },
        { incoming: { status: string }[] },
        { count: number }
      ];

      const unreadInstructor = (inboxData.messages ?? []).filter((m) => !m.isRead).length;
      const pendingRequests = (reqData.incoming ?? []).filter((m) => m.status === 'pending').length;
      const unreadPrivate = unreadData.count ?? 0;

      setCounts({
        unreadInstructor,
        pendingRequests,
        unreadPrivate,
        total: unreadInstructor + pendingRequests + unreadPrivate,
      });
    } catch {
      // silent — never break the app
    }
  }, [user]);

  useEffect(() => {
    if (!token || !user || user.role === 'admin') {
      setCounts(ZERO);
      return;
    }
    void fetchCounts();
    const id = setInterval(() => void fetchCounts(), 15_000);
    return () => clearInterval(id);
  }, [fetchCounts, token, user]);

  return (
    <NotificationContext.Provider value={{ counts, refresh: fetchCounts }}>
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications() {
  return useContext(NotificationContext);
}
