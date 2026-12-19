const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function time(iso: string) {
  const d = new Date(iso);
  const h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "just now", "12m ago", "2h ago", "3d ago". */
export function ago(iso: string) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function shortDate(iso: string) {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Today", "Yesterday", or "Dec 6". */
export function dayLabel(iso: string) {
  const diff = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return shortDate(iso);
}

export function dateRange(startIso: string, endIso: string) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  return s.getMonth() === e.getMonth()
    ? `${MONTHS[s.getMonth()]} ${s.getDate()} to ${e.getDate()}`
    : `${shortDate(startIso)} to ${shortDate(endIso)}`;
}

export function daysLeft(endIso: string) {
  const n = Math.max(0, Math.ceil((new Date(endIso).getTime() - Date.now()) / 864e5));
  return n === 1 ? '1 day left' : `${n} days left`;
}

export function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function clock(hour: number, minute: number) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return time(d.toISOString());
}

export function groupByDay<T extends { createdAt: string }>(items: T[]) {
  const groups: { label: string; items: T[] }[] = [];
  for (const item of items) {
    const label = dayLabel(item.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

/** 1284 → "1,284". */
export function commas(n: number) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
