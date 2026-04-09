/**
 * SQLite CURRENT_TIMESTAMP stores "YYYY-MM-DD HH:MM:SS" — always UTC but
 * without a Z suffix. JS engines parse the space-separated form as local time,
 * causing each user to see a different (wrong) time. This fixes it.
 */
export function parseDbDate(raw: string): Date {
  if (raw.includes('T') || raw.endsWith('Z')) return new Date(raw);
  return new Date(raw.replace(' ', 'T') + 'Z');
}

export function formatChatTime(raw: string): string {
  return parseDbDate(raw).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatFullDate(raw: string): string {
  return parseDbDate(raw).toLocaleString();
}
