import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useApi } from '../api/client';
import { CourseChatPanel } from '../components/CourseChatPanel';
import { formatChatTime, formatFullDate } from '../utils/dateUtils';
import { useNotifications } from '../state/NotificationContext';

// ─── Types ───────────────────────────────────────────────────────────────────

type InboxMsg = {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  isRead: boolean;
  fromAdmin: string;
};

type UserItem = { id: number; name: string; email: string };
type RequestItem = {
  id: number;
  userId: number;
  name: string;
  email: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
};
type ChatMessage = {
  id: number;
  userId: number;
  userName: string;
  content: string;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
  attachmentMime?: string | null;
  createdAt: string;
  isMe: boolean;
};
type CourseItem = { id: number; title: string; slug: string; description: string | null };

type Tab = 'instructor' | 'private' | 'peer';

// ─── Tab button ───────────────────────────────────────────────────────────────

const TabBtn: React.FC<{
  active: boolean;
  onClick: () => void;
  label: string;
  badge?: number;
}> = ({ active, onClick, label, badge }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
      active
        ? 'bg-primary text-white shadow'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60'
    }`}
  >
    {label}
    {badge != null && badge > 0 && (
      <span
        className={`inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[0.6rem] font-bold ${
          active ? 'bg-white/30 text-white' : 'bg-primary text-white'
        }`}
      >
        {badge}
      </span>
    )}
  </button>
);

// ─── Instructor Messages tab ──────────────────────────────────────────────────

const InstructorTab: React.FC<{ onRead: () => void }> = ({ onRead }) => {
  const api = useApi();
  const [messages, setMessages] = useState<InboxMsg[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ messages: InboxMsg[] }>('/inbox')
      .then((r) => setMessages(r.data.messages))
      .catch(() => setMessages([]))
      .finally(() => setLoading(false));
  }, [api]);

  const markRead = async (id: number) => {
    try {
      await api.post(`/inbox/${id}/read`);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, isRead: true } : m)));
      onRead();
    } catch { /* ignore */ }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (messages.length === 0)
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <span className="text-4xl">📭</span>
        <p className="text-sm text-slate-500 dark:text-slate-400">No messages from instructors yet.</p>
      </div>
    );

  return (
    <ul className="space-y-3">
      {messages.map((m) => (
        <li
          key={m.id}
          className={`rounded-2xl border p-4 transition ${
            m.isRead
              ? 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40'
              : 'border-primary/40 bg-primary/5'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{m.subject}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                From {m.fromAdmin} · {formatFullDate(m.createdAt)}
              </p>
            </div>
            {!m.isRead && (
              <button
                type="button"
                onClick={() => void markRead(m.id)}
                className="text-xs text-sky-600 hover:underline dark:text-sky-400"
              >
                Mark as read
              </button>
            )}
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{m.body}</p>
        </li>
      ))}
    </ul>
  );
};

// ─── Private Messages tab ─────────────────────────────────────────────────────

const PrivateTab: React.FC<{ onRespond: () => void }> = ({ onRespond }) => {
  const api = useApi();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [incoming, setIncoming] = useState<RequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<RequestItem[]>([]);
  const [conversations, setConversations] = useState<UserItem[]>([]);
  const [unreadByUser, setUnreadByUser] = useState<Record<number, number>>({});
  const [activeUserId, setActiveUserId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [fileUploading, setFileUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const outgoingStatusByUserId = useMemo(
    () => Object.fromEntries(outgoing.map((o) => [String(o.userId), o.status])),
    [outgoing]
  );

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, requestsRes, convRes] = await Promise.all([
        api.get<{ users: UserItem[] }>('/private-messages/users'),
        api.get<{ incoming: RequestItem[]; outgoing: RequestItem[] }>('/private-messages/requests'),
        api.get<{ conversations: UserItem[] }>('/private-messages/conversations'),
      ]);
      setUsers(usersRes.data.users ?? []);
      setIncoming(requestsRes.data.incoming ?? []);
      setOutgoing(requestsRes.data.outgoing ?? []);
      const convList = convRes.data.conversations ?? [];
      setConversations(convList);
      // fetch per-conversation unread counts
      const unreadMap: Record<number, number> = {};
      await Promise.all(
        convList.map(async (c) => {
          try {
            const r = await api.get<{ count: number }>(`/private-messages/conversations/${c.id}/unread-count`);
            unreadMap[c.id] = r.data.count ?? 0;
          } catch { unreadMap[c.id] = 0; }
        })
      );
      setUnreadByUser(unreadMap);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to load.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadAll(); }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendRequest = async (toUserId: number) => {
    try {
      await api.post('/private-messages/requests', { toUserId });
      await loadAll();
    } catch (err: any) { setError(err.response?.data?.message ?? 'Failed.'); }
  };

  const respondRequest = async (requestId: number, action: 'accept' | 'reject') => {
    try {
      await api.post(`/private-messages/requests/${requestId}/respond`, { action });
      await loadAll();
      onRespond();
    } catch (err: any) { setError(err.response?.data?.message ?? 'Failed.'); }
  };

  const loadConversation = async (otherUserId: number) => {
    setActiveUserId(otherUserId);
    setError(null);
    try {
      const res = await api.get<{ messages: ChatMessage[] }>(
        `/private-messages/conversations/${otherUserId}/messages`
      );
      setMessages(res.data.messages ?? []);
      await api.post(`/private-messages/conversations/${otherUserId}/read`).catch(() => {});
      setUnreadByUser((prev) => ({ ...prev, [otherUserId]: 0 }));
      onRespond();
    } catch (err: any) {
      setMessages([]);
      setError(err.response?.data?.message ?? 'Failed to load conversation.');
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUserId || !input.trim()) return;
    try {
      const res = await api.post<{ message: ChatMessage }>(
        `/private-messages/conversations/${activeUserId}/messages`,
        { content: input.trim() }
      );
      setMessages((prev) => [...prev, res.data.message]);
      setInput('');
    } catch (err: any) { setError(err.response?.data?.message ?? 'Failed to send.'); }
  };

  const sendFile = async (file: File) => {
    if (!activeUserId) return;
    setFileUploading(true);
    setError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api.post<{ message: ChatMessage }>(
        `/private-messages/conversations/${activeUserId}/files`,
        { fileName: file.name, mimeType: file.type || 'application/octet-stream', dataBase64 }
      );
      setMessages((prev) => [...prev, res.data.message]);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to upload file.');
    } finally {
      setFileUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading…</p>;

  const activeUser = conversations.find((c) => c.id === activeUserId);

  return (
    <div className="space-y-5">
      {error && <p className="text-xs text-red-500">{error}</p>}

      {/* All users */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          All users
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {users.map((u) => {
            const status = outgoingStatusByUserId[String(u.id)];
            return (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{u.name}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                </div>
                {status ? (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[0.65rem] capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {status}
                  </span>
                ) : (
                  <button className="btn-outline text-xs" onClick={() => void sendRequest(u.id)}>
                    Send request
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Incoming requests */}
      {incoming.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400">
            Incoming requests
          </h3>
          <div className="space-y-2">
            {incoming.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2 dark:border-amber-800/40 dark:bg-slate-900/60"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{r.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{r.email}</p>
                </div>
                {r.status === 'pending' ? (
                  <div className="flex gap-2">
                    <button className="btn-primary text-xs" onClick={() => void respondRequest(r.id, 'accept')}>Accept</button>
                    <button className="btn-outline text-xs" onClick={() => void respondRequest(r.id, 'reject')}>Reject</button>
                  </div>
                ) : (
                  <span className="text-xs capitalize text-slate-500">{r.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conversations */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          Private chats
        </h3>
        {conversations.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No accepted chats yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {conversations.map((c) => {
              const unread = unreadByUser[c.id] ?? 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void loadConversation(c.id)}
                  className={`relative rounded-full border px-3 py-1 text-xs transition ${
                    activeUserId === c.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {c.name}
                  {unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[0.6rem] font-bold text-white">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {activeUserId && (
          <>
            {activeUser && (
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Chat with <span className="text-primary">{activeUser.name}</span>
              </p>
            )}
            <div className="h-72 overflow-y-auto space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
              {messages.length === 0 ? (
                <p className="text-slate-500">No messages yet.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`flex ${m.isMe ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[75%] rounded-xl px-3 py-2 ${
                        m.isMe
                          ? 'bg-primary text-white'
                          : 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {!m.isMe && <p className="text-[0.65rem] font-semibold mb-0.5">{m.userName}</p>}
                      {m.content && !m.content.startsWith('[File]') && (
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      )}
                      {m.attachmentUrl && (
                        <div className="mt-1">
                          {m.attachmentMime?.startsWith('image/') ? (
                            <img src={m.attachmentUrl} alt={m.attachmentName ?? 'image'} className="max-w-[200px] rounded-lg" />
                          ) : (
                            <a
                              href={m.attachmentUrl}
                              download={m.attachmentName ?? true}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[0.7rem] font-medium transition ${
                                m.isMe
                                  ? 'border-white/30 bg-white/10 text-white hover:bg-white/20'
                                  : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100'
                              }`}
                            >
                              <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
                              </svg>
                              <span className="max-w-[140px] truncate">{m.attachmentName ?? 'Download file'}</span>
                            </a>
                          )}
                        </div>
                      )}
                      <p className="mt-0.5 text-[0.6rem] opacity-60">
                        {formatChatTime(m.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>
            <form onSubmit={sendMessage} className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Write a private message…"
                className="flex-1 rounded-2xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-primary dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void sendFile(f); }}
              />
              <button
                type="button"
                title="Attach file"
                disabled={fileUploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition hover:border-primary hover:text-primary disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              >
                {fileUploading ? (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                  </svg>
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66L9.41 17.41a2 2 0 01-2.83-2.83l8.49-8.48" />
                  </svg>
                )}
              </button>
              <button type="submit" className="btn-primary text-xs" disabled={!input.trim() || fileUploading}>
                Send
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

// ─── Peer Learning tab ────────────────────────────────────────────────────────

const PeerTab: React.FC = () => {
  const api = useApi();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState('');

  useEffect(() => {
    api
      .get<CourseItem[]>('/courses')
      .then((r) => {
        setCourses(r.data);
        if (r.data.length > 0) setSelectedSlug(r.data[0].slug);
      })
      .catch(() => setCourses([]))
      .finally(() => setLoading(false));
  }, [api]);

  if (loading) return <p className="text-sm text-slate-500">Loading courses…</p>;
  if (courses.length === 0) return <p className="text-sm text-slate-500">No courses available.</p>;

  return (
    <div className="space-y-4">
      <div className="max-w-sm">
        <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">Select course discussion</label>
        <select
          value={selectedSlug}
          onChange={(e) => setSelectedSlug(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-primary dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
        >
          {courses.map((c) => (
            <option key={c.id} value={c.slug}>{c.title}</option>
          ))}
        </select>
      </div>
      {selectedSlug && (
        <CourseChatPanel
          courseSlug={selectedSlug}
          courseTitle={courses.find((c) => c.slug === selectedSlug)?.title ?? 'Course'}
        />
      )}
    </div>
  );
};

// ─── Main InboxPage ───────────────────────────────────────────────────────────

export const InboxPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('instructor');
  const { counts, refresh } = useNotifications();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Inbox</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          All your messages in one place.
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-slate-900/50">
        <TabBtn active={tab === 'instructor'} onClick={() => { setTab('instructor'); refresh(); }} label="Instructor Messages" badge={counts.unreadInstructor} />
        <TabBtn active={tab === 'private'} onClick={() => { setTab('private'); refresh(); }} label="Private Messages" badge={counts.pendingRequests + counts.unreadPrivate} />
        <TabBtn active={tab === 'peer'} onClick={() => { setTab('peer'); }} label="Peer Learning" />
      </div>

      {/* Tab content */}
      <div>
        {tab === 'instructor' && <InstructorTab onRead={refresh} />}
        {tab === 'private' && <PrivateTab onRespond={refresh} />}
        {tab === 'peer' && <PeerTab />}
      </div>
    </div>
  );
};
