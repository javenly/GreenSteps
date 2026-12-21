import { useEffect, useState } from 'react';

/** Returns the epoch ms of the next 00:00:00.000 UTC. */
export function nextUtcMidnightMs(now = Date.now()): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

/** Returns the epoch ms of the next Monday 00:00:00.000 UTC. */
export function nextUtcMondayMs(now = Date.now()): number {
  const d = new Date(now);
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const daysUntilMonday = ((8 - day) % 7) || 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysUntilMonday, 0, 0, 0, 0);
}

/** Formats a duration in ms as "HH:MM:SS" or "Xd HH:MM:SS". */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const hms = `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  return days > 0 ? `${days}d ${hms}` : hms;
}

/** Live 1-second countdown hook that rolls over automatically at target. */
export function useCountdown(getTargetMs: () => number): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return formatCountdown(getTargetMs() - now);
}
