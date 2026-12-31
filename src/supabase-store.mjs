// Data store over the shared Supabase project (tables public.transport_*, see database/supabase/001_transport_tables.sql).
// Same methods as src/demo-store.mjs. Used when DATA_MODE=supabase (the Vercel demo). The app is a trusted server: it signs in to
// Supabase Auth as one server account (role 'server' for app 'transport') and reads and writes through PostgREST, so row level
// security is the lock. No service-role key is used. Settings come from the environment, never from this repo:
//   SUPABASE_URL, SUPABASE_ANON_KEY (the publishable key), TRANSPORT_SERVER_EMAIL, TRANSPORT_SERVER_PASSWORD.
import { randomUUID } from 'node:crypto';
import { distanceKm } from '../lib/business/geo-distance-rule/geoDistance.mjs';
import { BUSY, rideScope } from './workflow.mjs';
import { cleanValue } from './sample-display.mjs';

// The sample accounts are rows in transport_users (see database/supabase/demo_seed.sql). Their shared password is the host setting DEMO_LOGIN_PASSWORD, never in code.
export const DEMO_ACCOUNTS = [
  { email: 'requester1@example.test', role: 'user', name: 'Thabo Mokoena' },
  { email: 'requester2@example.test', role: 'user', name: 'Palesa Nkosi' },
  { email: 'supervisor@example.test', role: 'supervisor', name: 'Refilwe Molefe' },
  { email: 'admin@example.test', role: 'admin', name: 'Johan van Wyk' },
  { email: 'driver1@example.test', role: 'driver', name: 'Sizwe Ndlovu' },
  { email: 'driver2@example.test', role: 'driver', name: 'Kagiso Sithole' },
];
const enc = encodeURIComponent;
const full = (o) => (o ? `${o.name ?? ''} ${o.surname ?? ''}`.trim() : null);
// PostgREST answers 404 (PGRST205) when a table is not in its schema cache, i.e. a migration has not been applied yet.
const missingTable = (e) => e?.status === 404 || /PGRST205|42P01/.test(String(e?.message));
const notSetUp = async (fn) => { try { return await fn(); } catch (e) { if (missingTable(e)) throw Object.assign(new Error('Trip messages are not switched on for this site yet.'), { code: 'NOT_SET_UP' }); throw e; } };
const inList = (ids) => `in.(${ids.map((i) => `"${String(i).replace(/"/g, '')}"`).join(',')})`;

/** Report reads: rows per request, and the most trips one report reads (a year of a busy site). */
export const REPORT_PAGE = 1000, REPORT_MAX = 50000;

export function createSupabaseStore(cfg, fetchFn = fetch) {
  const { url, anonKey, email, password } = cfg;
  let token = null; let tokenExp = 0;
  async function jwt() {
    if (token && Date.now() < tokenExp - 60000) return token;
    const r = await fetchFn(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    if (!r.ok) throw new Error(`Server sign-in to the database failed (${r.status}).`);
    const j = await r.json(); token = j.access_token; tokenExp = Date.now() + (j.expires_in ?? 3600) * 1000; return token;
  }
  async function rest(method, table, { query = '', body, prefer, count } = {}) {
    const headers = { apikey: anonKey, Authorization: `Bearer ${await jwt()}`, 'Content-Type': 'application/json' };
    const pf = [prefer, count ? 'count=exact' : null].filter(Boolean).join(','); if (pf) headers.Prefer = pf;
    const r = await fetchFn(`${url}/rest/v1/${table}${query ? `?${query}` : ''}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) { const t = await r.text(); throw Object.assign(new Error(`Database error on ${table} (${r.status}): ${t.slice(0, 200)}`), { status: r.status }); }
    const text = await r.text();
    // Round 38: sample rows in client words (src/sample-display.mjs) until the owner applies the reviewed SQL.
    return { rows: text ? cleanValue(JSON.parse(text)) : [], count: count ? Number((r.headers.get('content-range') ?? '*/0').split('/')[1]) : undefined };
  }
  const get = async (table, query) => (await rest('GET', table, { query })).rows;
  const one = async (table, query) => (await get(table, `${query}&limit=1`))[0] ?? null;
  const RIDE_SEL = 'select=*,p:transport_profiles(name,surname),d:transport_drivers(name,surname)';
  const shape = (r) => { if (!r) return null; const { p, d, ...rest } = r; return { ...rest, requester: full(p) ?? r.user_id, driver_name: full(d) }; };

  const store = {
    mode: 'demo', backend: 'supabase',
    demoAccounts: () => DEMO_ACCOUNTS.map((a) => ({ ...a })),
    async close() {},
    // sessions (the guard's get/set/delete): kept in the database because serverless instances share no memory
    sessionStore: {
      async get(id) { const r = await one('transport_sessions', `id=eq.${enc(id)}&select=uid,seen`); return r ? { uid: r.uid, seen: Number(r.seen) } : undefined; },
      async set(id, v) { await rest('POST', 'transport_sessions', { query: 'on_conflict=id', body: { id, uid: v.uid ?? null, seen: v.seen }, prefer: 'resolution=merge-duplicates,return=minimal' }); },
      async delete(id) { await rest('DELETE', 'transport_sessions', { query: `id=eq.${enc(id)}`, prefer: 'return=minimal' }); },
    },
    // sign-in adapter
    async findUserByLogin(login) { return one('transport_users', `email=eq.${enc(login)}&select=*`); },
    async findUserById(id) { return one('transport_users', `id=eq.${enc(id)}&select=*`); },
    async updatePasswordHash(id, h) { await rest('PATCH', 'transport_users', { query: `id=eq.${enc(id)}`, body: { password_hash: h }, prefer: 'return=minimal' }); },
    async countAttempts(key, since) { return (await rest('GET', 'transport_auth_rate_limits', { query: `rl_key=eq.${enc(key)}&at_sec=gte.${Number(since)}&select=id&limit=1`, count: true })).count; },
    async recordAttempt(key, at) { await rest('POST', 'transport_auth_rate_limits', { body: { rl_key: key, at_sec: at }, prefer: 'return=minimal' }); },
    async clearAttempts(key) { await rest('DELETE', 'transport_auth_rate_limits', { query: `rl_key=eq.${enc(key)}`, prefer: 'return=minimal' }); },
    async purgeAttempts(before) { await rest('DELETE', 'transport_auth_rate_limits', { query: `at_sec=lt.${Number(before)}`, prefer: 'return=minimal' }); },
    // data
    async nameOf(id) {
      const p = await one('transport_profiles', `id=eq.${enc(id)}&select=name,surname`);
      if (p) return full(p);
      const d = await one('transport_drivers', `id=eq.${enc(id)}&select=name,surname`);
      return d ? full(d) : id;
    },
    async listPlaces(all = false) {
      return (await get('transport_places', `select=id,name,latitude,longitude,active${all ? '' : '&active=eq.true'}&order=name`)).map((p) => ({ key: p.id, name: p.name, lat: p.latitude, lng: p.longitude, active: p.active }));
    },
    async savePlace(id, v) {
      const row = { name: v.name, latitude: v.lat, longitude: v.lng, active: v.active !== false };
      if (id) { const r = (await rest('PATCH', 'transport_places', { query: `id=eq.${enc(id)}`, body: row, prefer: 'return=representation' })).rows; if (!r.length) return null; }
      else { id = randomUUID(); await rest('POST', 'transport_places', { body: { id, ...row }, prefer: 'return=minimal' }); }
      return { key: id, name: v.name, lat: v.lat, lng: v.lng, active: v.active !== false };
    },
    /** POPIA: blank the personal details of finished trips. Returns how many rows changed. */
    async anonymiseRides(ids) {
      if (!ids.length) return 0;
      const r = await rest('PATCH', 'transport_rides', { query: `id=${enc(inList(ids))}&status=in.(completed,rejected,cancelled)`, body: { pickup_address: '[removed]', destination_address: '[removed]', purpose: null, rejection_reason: null, destination_latitude: null, destination_longitude: null, pickup_latitude: null, pickup_longitude: null, items: null, cost_centre: null }, prefer: 'return=representation' });
      await rest('PATCH', 'transport_ride_events', { query: `ride_id=${enc(inList(ids))}`, body: { note: null }, prefer: 'return=minimal' });
      try { await rest('PATCH', 'transport_trip_messages', { query: `ride_id=${enc(inList(ids))}`, body: { text: '[removed]' }, prefer: 'return=minimal' }); }
      catch (e) { if (!missingTable(e)) throw e; } // 003 not applied yet: there are no trip messages to blank
      await rest('DELETE', 'transport_notices', { query: `ride_id=${enc(inList(ids))}`, prefer: 'return=minimal' }); // notices repeat the addresses
      return r.rows.length;
    },
    async listRides(user, opts = {}) {
      const sc = rideScope(user); if (sc.none) return []; // closed by default: an unknown role lists nothing
      let f = sc.user_id !== undefined ? `&user_id=eq.${enc(sc.user_id)}` : sc.driver_id !== undefined ? `&driver_id=eq.${enc(sc.driver_id)}` : '';
      if (!opts.report) return (await get('transport_rides', `${RIDE_SEL}${f}&order=created_at.desc&limit=500`)).map(shape);
      // Reports (round 52): the date range is filtered in the database and every trip in it is read in pages of
      // REPORT_PAGE, so a busy month is never cut at the 500 work-list rows or the database's 1,000-row cap.
      if (opts.from) f += `&created_at=gte.${enc(new Date(opts.from).toISOString())}`;
      if (opts.to) f += `&created_at=lte.${enc(new Date(opts.to).toISOString())}`;
      const out = [];
      for (let at = 0; at < REPORT_MAX; at += REPORT_PAGE) {
        const page = await get('transport_rides', `${RIDE_SEL}${f}&order=created_at.desc,id.desc&limit=${REPORT_PAGE}&offset=${at}`);
        out.push(...page);
        if (page.length < REPORT_PAGE) break;
      }
      return out.map(shape);
    },
    async getRide(id) { return shape(await one('transport_rides', `${RIDE_SEL}&id=eq.${enc(id)}`)); },
    async rideEvents(id) {
      const ev = await get('transport_ride_events', `ride_id=eq.${enc(id)}&select=id,ride_id,actor_id,type,note,at&order=at,id`);
      const ids = [...new Set(ev.map((e) => e.actor_id))]; const names = {};
      if (ids.length) {
        for (const t of ['transport_profiles', 'transport_drivers']) for (const r of await get(t, `id=${enc(inList(ids))}&select=id,name,surname`)) names[r.id] = full(r);
      }
      return ev.map((e) => ({ ...e, actor: names[e.actor_id] ?? e.actor_id }));
    },
    async createRide(user, v) {
      const id = randomUUID();
      const km = v.destination_latitude != null && v.destination_longitude != null ? distanceKm(v.pickup_latitude, v.pickup_longitude, v.destination_latitude, v.destination_longitude) : null;
      await rest('POST', 'transport_rides', { body: { id, user_id: user.id, pickup_latitude: v.pickup_latitude ?? null, pickup_longitude: v.pickup_longitude ?? null, pickup_address: v.pickup_address ?? null, destination_latitude: v.destination_latitude ?? null, destination_longitude: v.destination_longitude ?? null, destination_address: v.destination_address ?? null, vehicle_type: v.vehicle_type, status: 'pending', distance_text: v.distance_text ?? (km == null ? null : `${km} km (straight line)`), duration_text: v.duration_text ?? null, scheduled_at: v.scheduled_at ?? null, passenger_count: v.passenger_count ?? 1, purpose: v.purpose ?? null, kind: v.kind ?? 'people', items: v.items ?? null, cost_centre: v.cost_centre ?? null }, prefer: 'return=minimal' });
      await rest('POST', 'transport_ride_events', { body: { ride_id: id, actor_id: user.id, type: 'requested' }, prefer: 'return=minimal' });
      return store.getRide(id);
    },
    /** Moves a trip to its next status. Fails with code CONFLICT if someone else changed it first, or if the driver is no longer free. */
    async transition(ride, actor, action, to, extra = {}) {
      const conflict = (m) => Object.assign(new Error(m), { code: 'CONFLICT' });
      const now = new Date().toISOString();
      if (action === 'assign') {
        const d = await store.getDriver(extra.driver_id);
        if (!d || !d.is_available || await store.driverBusy(extra.driver_id)) throw conflict('That driver is not free.');
      }
      const set = { status: to };
      if (action === 'approve') { set.approved_by = actor.id; set.approved_at = now; }
      if (action === 'reject') set.rejection_reason = extra.reason;
      if (action === 'assign') { set.driver_id = extra.driver_id; set.accepted_at = now; }
      if (action === 'unassign' || action === 'decline') set.driver_id = null;
      if (action === 'complete') set.completed_at = now;
      if (action === 'cancel') set.cancelled_at = now;
      // the status in the filter makes the change atomic: if someone else moved the trip first, no row matches
      // 004_one_busy_trip_per_driver.sql adds a unique index, so of two assigns of one driver at the same moment the
      // database refuses the second (409, code 23505): that is the same "not free" answer, not a server error.
      let res;
      try { res = await rest('PATCH', 'transport_rides', { query: `id=eq.${enc(ride.id)}&status=eq.${enc(ride.status)}&select=id`, body: set, prefer: 'return=representation' }); }
      catch (e) { if (e.status === 409 || /23505/.test(String(e.message))) throw conflict('That driver is not free.'); throw e; }
      if (res.rows.length !== 1) throw conflict('This trip was changed by someone else.');
      const note = extra.reason ?? (extra.driver_id ? await store.nameOf(extra.driver_id) : null);
      await rest('POST', 'transport_ride_events', { body: { ride_id: ride.id, actor_id: actor.id, type: action, note }, prefer: 'return=minimal' });
      return store.getRide(ride.id);
    },
    async contactOf(id) { const r = await one('transport_users', `id=eq.${enc(id)}&select=email,phone`); return r ? { name: await store.nameOf(id), email: r.email, phone: r.phone ?? null } : null; },
    async addNotice(userId, rideId, text) { await rest('POST', 'transport_notices', { body: { user_id: userId, ride_id: rideId, text }, prefer: 'return=minimal' }); },
    async listNotices(userId) { return get('transport_notices', `user_id=eq.${enc(userId)}&select=id,ride_id,text,created_at,read_at&order=id.desc&limit=20`); },
    async markNoticesRead(userId, rideId = null) { await rest('PATCH', 'transport_notices', { query: `user_id=eq.${enc(userId)}&read_at=is.null${rideId ? `&ride_id=eq.${enc(rideId)}` : ''}`, body: { read_at: new Date().toISOString() }, prefer: 'return=minimal' }); },
    async unreadNotices(userId) { return (await rest('GET', 'transport_notices', { query: `user_id=eq.${enc(userId)}&read_at=is.null&select=id&limit=1`, count: true })).count; },
    // trip messages (database/supabase/003_trip_messages.sql). Until 003 is applied the table is missing and these throw with code NOT_SET_UP.
    async addTripMessage(rideId, authorId, text) {
      const rows = await notSetUp(() => rest('POST', 'transport_trip_messages', { body: { ride_id: rideId, author_id: authorId, text }, prefer: 'return=representation' }));
      const m = rows.rows[0]; return { id: m.id, ride_id: m.ride_id, author_id: m.author_id, text: m.text, created_at: m.created_at, author: await store.nameOf(authorId) };
    },
    async listTripMessages(rideId, limit = 200) {
      const rows = (await notSetUp(() => rest('GET', 'transport_trip_messages', { query: `ride_id=eq.${enc(rideId)}&select=id,ride_id,author_id,text,created_at&order=id.desc&limit=${Number(limit)}` }))).rows.reverse();
      const ids = [...new Set(rows.map((m) => m.author_id))]; const names = {};
      if (ids.length) for (const t of ['transport_profiles', 'transport_drivers']) for (const r of await get(t, `id=${enc(inList(ids))}&select=id,name,surname`)) names[r.id] = full(r);
      return rows.map((m) => ({ ...m, author: names[m.author_id] ?? m.author_id }));
    },
    async countTripMessages(rideId) { return (await notSetUp(() => rest('GET', 'transport_trip_messages', { query: `ride_id=eq.${enc(rideId)}&select=id&limit=1`, count: true }))).count; },
    async userIdsOfType(types) { return (await get('transport_users', `user_type=in.(${types.map(enc).join(',')})&select=id`)).map((u) => u.id); },
    async findDriverByReg(reg) { return one('transport_drivers', `registration_number=eq.${enc(reg)}&select=*`); },
    async listDrivers() { return get('transport_drivers', 'select=*&order=name'); },
    async getDriver(id) { return one('transport_drivers', `id=eq.${enc(id)}&select=*`); },
    async setDriverLocation(id, lat, lng) { await rest('PATCH', 'transport_drivers', { query: `id=eq.${enc(id)}`, body: { current_latitude: lat, current_longitude: lng, location_at: new Date().toISOString() }, prefer: 'return=minimal' }); },
    async setDriverAvailable(id, on) { await rest('PATCH', 'transport_drivers', { query: `id=eq.${enc(id)}`, body: { is_available: !!on }, prefer: 'return=minimal' }); },
    async driverBusy(id) { return (await rest('GET', 'transport_rides', { query: `driver_id=eq.${enc(id)}&status=in.(${BUSY.join(',')})&select=id&limit=1`, count: true })).count > 0; },
  };
  return store;
}
