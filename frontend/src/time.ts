const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const asDate = (value: string | Date): Date => (value instanceof Date ? value : new Date(value));

/** "just now", "12m", "3h", "Yesterday", "12 Dec" */
export const relativeTime = (value?: string | Date): string => {
  if (!value) return '';
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();

  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h`;
  if (diff < 2 * DAY) return 'Yesterday';
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

/** "Today", "Yesterday", "12 December 2026" */
export const dayLabel = (value: string | Date): string => {
  const date = asDate(value);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
};

export const clockTime = (value: string | Date): string =>
  asDate(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export const fullDate = (value?: string): string => {
  if (!value) return '';
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
};

export const greeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
};

export const initials = (user?: { firstName?: string; lastName?: string } | null): string => {
  if (!user) return '?';
  const first = user.firstName?.trim().charAt(0) ?? '';
  const last = user.lastName?.trim().charAt(0) ?? '';
  return `${first}${last}`.toUpperCase() || '?';
};
