import React, { useEffect, useMemo, useState } from 'react';
import { useApi } from '../api/client';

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

export const PrivateMessagesPage: React.FC = () => {
  const api = useApi();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [incoming, setIncoming] = useState<RequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<RequestItem[]>([]);
  const [conversations, setConversations] = useState<UserItem[]>([]);
  const [activeUserId, setActiveUserId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [fileUploading, setFileUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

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
        api.get<{ conversations: UserItem[] }>('/private-messages/conversations')
      ]);
      setUsers(usersRes.data.users ?? []);
      setIncoming(requestsRes.data.incoming ?? []);
      setOutgoing(requestsRes.data.outgoing ?? []);
      setConversations(convRes.data.conversations ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to load private messages.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const sendRequest = async (toUserId: number) => {
    try {
      await api.post('/private-messages/requests', { toUserId });
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to send request.');
    }
  };

  const respondRequest = async (requestId: number, action: 'accept' | 'reject') => {
    try {
      await api.post(`/private-messages/requests/${requestId}/respond`, { action });
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to respond.');
    }
  };

  const loadConversation = async (otherUserId: number) => {
    setActiveUserId(otherUserId);
    setError(null);
    try {
      const res = await api.get<{ messages: ChatMessage[] }>(
        `/private-messages/conversations/${otherUserId}/messages`
      );
      setMessages(res.data.messages ?? []);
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
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to send message.');
    }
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Private Messages</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Send private chat requests by email user list. Chat unlocks after acceptance.
        </p>
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-600 dark:text-slate-500">Loading...</p>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">All users</h2>
            <div className="grid gap-2 md:grid-cols-2">
              {users.map((u) => {
                const status = outgoingStatusByUserId[String(u.id)];
                return (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{u.name}</p>
                      <p className="truncate text-xs text-slate-600 dark:text-slate-400">{u.email}</p>
                    </div>
                    {status ? (
                      <span className="rounded-full bg-slate-200 px-2 py-1 text-[0.65rem] capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200">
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
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">Incoming requests</h2>
            {incoming.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">No incoming requests.</p>
            ) : (
              <div className="space-y-2">
                {incoming.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{r.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{r.email}</p>
                    </div>
                    {r.status === 'pending' ? (
                      <div className="flex items-center gap-2">
                        <button className="btn-primary text-xs" onClick={() => void respondRequest(r.id, 'accept')}>
                          Accept
                        </button>
                        <button className="btn-outline text-xs" onClick={() => void respondRequest(r.id, 'reject')}>
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs capitalize text-slate-600 dark:text-slate-400">{r.status}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Private chats</h2>
            <div className="flex flex-wrap gap-2">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">No accepted chats yet.</p>
              ) : (
                conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void loadConversation(c.id)}
                    className={`rounded-full border px-3 py-1 text-xs ${
                      activeUserId === c.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {c.name}
                  </button>
                ))
              )}
            </div>
            {activeUserId && (
              <>
                <div className="h-64 overflow-y-auto space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  {messages.length === 0 ? (
                    <p className="text-slate-600 dark:text-slate-400">No messages yet.</p>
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
                                <img
                                  src={m.attachmentUrl}
                                  alt={m.attachmentName ?? 'image'}
                                  className="max-w-[200px] rounded-lg"
                                />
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
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={sendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Write a private message..."
                    className="flex-1 rounded-2xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-primary dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void sendFile(file);
                    }}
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
          </section>
        </>
      )}
    </div>
  );
};
