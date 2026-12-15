export function toLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

export function formatFocusDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0 分';
  const safeSec = Math.floor(sec);
  const totalMin = Math.floor(safeSec / 60);
  if (totalMin < 1) return '<1 分';
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return hours > 0 ? `${hours} 时 ${String(mins).padStart(2, '0')} 分` : `${mins} 分`;
}

export function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  const d = new Date(ts);
  const now = new Date();
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `今天 ${hhmm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
}

export function formatCompactTimer(sec: number, prefix = ''): string {
  if (!Number.isFinite(sec) || sec <= 0) return `${prefix}00:00`;
  const safeSec = Math.floor(sec);
  // Keep sub-100m readouts as MM:SS (e.g. 61:01), switch 100m+ to H:MM:SS so ultra-long sessions never overflow
  if (safeSec >= 6000) {
    const hours = Math.floor(safeSec / 3600);
    const mins = Math.floor((safeSec % 3600) / 60);
    const rem = safeSec % 60;
    return `${prefix}${hours}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  const mins = Math.floor(safeSec / 60);
  const rem = safeSec % 60;
  return `${prefix}${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
