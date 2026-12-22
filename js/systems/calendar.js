// The daily map, the weekly galaxy, and how many days in a row.
import { TWISTS } from '../data/twists.js';

const pad = (n) => String(n).padStart(2, '0');
export const dayId = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 'YYYY-Www', the ISO week: it starts on Monday, and week 1 holds the first Thursday. */
export function weekId(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const year = t.getUTCFullYear();
  return `${year}-W${pad(Math.ceil(((t - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7))}`;
}

const DAILY = /^daily-(\d{4}-\d{2}-\d{2})$/;
const WEEKLY = /^weekly-((\d{4})-W(\d{2}))$/;
export const dailyOf = (seed) => DAILY.exec(seed || '')?.[1] || null;
export const weeklyOf = (seed) => WEEKLY.exec(seed || '')?.[1] || null;

/** The condition a weekly seed flies under. They take turns, so no week repeats the one before. */
export function weeklyTwist(seed) {
  const m = WEEKLY.exec(seed || '');
  return m ? TWISTS[(Number(m[2]) * 53 + Number(m[3])) % TWISTS.length].key : null;
}

/** Days in a row with a finished daily, up to today, or up to yesterday while today is still open. */
export function streakOf(daily, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (!daily[dayId(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (daily[dayId(d)]) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}
