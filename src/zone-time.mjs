// Times in the operation's own time zone, whatever zone the server runs in.
// Plain-JavaScript copy of the shared zone-time helper (the same functions as src/lib/zoneTime.ts in the other apps; one
// component for this job). A host such as Vercel runs in UTC, and an on-site server may run in local time, so nothing here
// uses the process zone: every date shown or used as "today" is worked out in appTimeZone().
// One zone per deployment: APP_TIME_ZONE (an IANA name such as Africa/Johannesburg), default Africa/Johannesburg.
// Pure; no libraries. Tested in tests/zone-time.test.mjs with the process in several zones.

export const DEFAULT_TIME_ZONE = 'Africa/Johannesburg';

/** True when the runtime knows this IANA zone name. */
export function isTimeZone(tz) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}

/** The deployment's zone: APP_TIME_ZONE when it is a real zone name, else Africa/Johannesburg. */
export function appTimeZone(env = typeof process === 'undefined' ? {} : process.env) {
  const z = String(env?.APP_TIME_ZONE ?? '').trim();
  return z && isTimeZone(z) ? z : DEFAULT_TIME_ZONE;
}

/** Year, month, day, hour, minute and second of an instant as a clock in that zone shows them. */
const PARTS = new Map();   // one formatter per zone: building one costs about 60 µs, using it about 5
export function zonedParts(at, tz) {
  let f = PARTS.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); PARTS.set(tz, f); }
  const p = f.formatToParts(at);
  const g = (t) => Number(p.find((x) => x.type === t)?.value);
  return { year: g('year'), month: g('month'), day: g('day'), hour: g('hour') % 24, minute: g('minute'), second: g('second') };
}

/** How many minutes the zone is ahead of UTC at that instant (Johannesburg: 120). */
export function zoneOffsetMinutes(at, tz) {
  const whole = new Date(Math.floor(at.getTime() / 1000) * 1000);
  const z = zonedParts(whole, tz);
  return Math.round((Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second) - whole.getTime()) / 60000);
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
/** A typed date and time ("2026-12-20T09:00") read as wall-clock time in the zone. A value that carries its zone ("...Z",
 *  "...+02:00") is taken as it is. Null when it is not a date and time. A time skipped by a daylight-saving change moves forward. */
export function zonedInstant(value, tz) {
  const v = String(value ?? '').trim();
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(v) && /^\d{4}-\d{2}-\d{2}T/.test(v)) { const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; }
  const m = LOCAL.exec(v); if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  if (new Date(guess).getUTCDate() !== d) return null;   // 31 February and the like
  const first = guess - zoneOffsetMinutes(new Date(guess), tz) * 60000;
  const second = guess - zoneOffsetMinutes(new Date(first), tz) * 60000;
  const z = zonedParts(new Date(second), tz);
  if (z.hour === h && z.minute === mi) return new Date(second);
  return new Date(Math.max(first, second));
}

/** The date (YYYY-MM-DD) in the zone at that instant; today's date by default. */
export function zonedToday(tz, now = new Date()) {
  const z = zonedParts(now, tz);
  return `${z.year}-${String(z.month).padStart(2, '0')}-${String(z.day).padStart(2, '0')}`;
}

/** "2026-12-18 00:30" in the zone: a spreadsheet-friendly date and time. Empty for no value. */
export function zonedDateTime(value, tz) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const z = zonedParts(d, tz); const p = (n) => String(n).padStart(2, '0');
  return `${z.year}-${p(z.month)}-${p(z.day)} ${p(z.hour)}:${p(z.minute)}`;
}
