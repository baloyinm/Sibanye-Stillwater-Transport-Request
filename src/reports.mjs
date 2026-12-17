// Pure report rules: summary counts and a safe CSV. No database here.
import { STATUSES, LABELS } from './workflow.mjs';
import { appTimeZone, zonedDateTime } from './zone-time.mjs';

/** Trips created between from and to (ISO strings, both optional). */
export function inRange(rides, from, to) {
  const f = from ? Date.parse(from) : -Infinity; const t = to ? Date.parse(to) : Infinity;
  return rides.filter((r) => { const c = Date.parse(r.created_at); return c >= f && c <= t; });
}

/** Counts as a list, biggest first, for bar charts. */
const sortCount = (o) => Object.entries(o).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

export function summarise(rides) {
  const by_status = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const by_vehicle = {}; const by_site = {}; const by_driver = {}; let passengers = 0; let km = 0; let decided = 0; let waitMs = 0;
  for (const r of rides) {
    by_status[r.status] = (by_status[r.status] ?? 0) + 1;
    by_vehicle[r.vehicle_type] = (by_vehicle[r.vehicle_type] ?? 0) + 1;
    const site = r.pickup_address || 'No pickup site'; by_site[site] = (by_site[site] ?? 0) + 1;
    if (r.driver_name) { const d = (by_driver[r.driver_name] ??= { trips: 0, completed: 0 }); d.trips++; if (r.status === 'completed') d.completed++; }
    if (r.status === 'completed') { passengers += Number(r.passenger_count) || 0; km += parseFloat(r.distance_text) || 0; }
    if (r.approved_at) { decided++; waitMs += Date.parse(r.approved_at) - Date.parse(r.created_at); }
  }
  return { total: rides.length, by_status, by_vehicle, by_site: sortCount(by_site), by_driver: Object.entries(by_driver).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.trips - a.trips || a.name.localeCompare(b.name)), completed_passengers: passengers, completed_km_straight_line: Math.round(km * 10) / 10,
    avg_minutes_to_approve: decided ? Math.round(waitMs / decided / 60000) : null };
}

/** Stop spreadsheet programs from running text that starts with = + - @ as a formula. */
export function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
/** The trip list as CSV. "Requested" is the date and time in the deployment's zone (APP_TIME_ZONE), as the controller reads it. */
export function toCsv(rides, tz = appTimeZone()) {
  const cols = ['id', 'created_at', 'status', 'requester', 'pickup_address', 'destination_address', 'vehicle_type', 'passenger_count', 'driver_name', 'distance_text', 'purpose'];
  const head = ['Trip', 'Requested', 'Status', 'Requester', 'From', 'To', 'Vehicle type', 'Passengers', 'Driver', 'Distance', 'Purpose'];
  return [head.join(','), ...rides.map((r) => cols.map((c) => csvCell(c === 'status' ? LABELS[r.status] : c === 'created_at' ? zonedDateTime(r[c], tz) : r[c])).join(','))].join('\r\n') + '\r\n';
}
