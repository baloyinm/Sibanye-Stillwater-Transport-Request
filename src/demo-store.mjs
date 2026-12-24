// DEMO data store: in memory, fake people and places, lost on restart. Everything here is made up.
import { hashPassword } from '../lib/data/php-session-auth-guard/node/auth_guard.mjs';
import { distanceKm } from '../lib/business/geo-distance-rule/geoDistance.mjs';
import { BUSY, rideScope } from './workflow.mjs';

export const DEMO_PASSWORD = 'demo-password-001';   // made up; works only in demo mode
const SITES = { // fake pickup points near a made-up mine area; coordinates are rough and not real addresses
  gate: ['Demo Gate A', -26.5200, 27.6100], shaft: ['Demo Shaft 1', -26.5000, 27.6500], hostel: ['Demo Hostel', -26.5400, 27.5800], depot: ['Demo Rotables Depot', -26.5100, 27.6000],
};

export async function createDemoStore(now = () => new Date().toISOString()) {
  const hash = await hashPassword(DEMO_PASSWORD);
  const users = []; const profiles = []; const drivers = []; const rides = []; const events = []; const notices = []; const tripMessages = [];
  let seq = 100;
  const nid = (p) => `${p}-${++seq}`;
  const addUser = (id, email, type, name, surname, extra = {}) => {
    users.push({ id, email, password_hash: hash, user_type: type, phone: extra.phone ?? null, created_at: now() });
    if (type === 'driver') drivers.push({ id, name, surname, z_number: extra.z, mining_operation: 'Demo Operation', car_type: extra.car, registration_number: extra.reg, is_available: true, current_latitude: extra.lat, current_longitude: extra.lng, created_at: now() });
    else profiles.push({ id, name, surname, z_number: extra.z, mining_operation: 'Demo Operation', specific_site: 'Demo Site', role: type, created_at: now() });
  };
  addUser('u-1', 'requester1@example.test', 'user', 'Demo', 'Requester One', { z: 'Z000001' });
  addUser('u-2', 'requester2@example.test', 'user', 'Demo', 'Requester Two', { z: 'Z000002' });
  addUser('a-1', 'admin@example.test', 'admin', 'Demo', 'Controller', { z: 'Z000010' });
  addUser('s-1', 'supervisor@example.test', 'supervisor', 'Demo', 'Supervisor', { z: 'Z000011' });
  addUser('d-1', 'driver1@example.test', 'driver', 'Demo', 'Driver One', { phone: '+27000000021', z: 'Z000021', car: 'Sedan', reg: 'DEMO 001 GP', lat: -26.5150, lng: 27.6050 });
  addUser('d-2', 'driver2@example.test', 'driver', 'Demo', 'Driver Two', { z: 'Z000022', car: 'Minibus', reg: 'DEMO 002 GP', lat: -26.5300, lng: 27.5900 });

  const event = (ride_id, actor_id, type, note = null) => events.push({ id: nid('e'), ride_id, actor_id, type, note, at: now() });
  const publicUser = (u) => ({ id: u.id, email: u.email, user_type: u.user_type, name: nameOf(u.id) });
  const nameOf = (id) => { const p = profiles.find((x) => x.id === id) || drivers.find((x) => x.id === id); return p ? `${p.name} ${p.surname ?? ''}`.trim() : id; };
  const dr = (id) => drivers.find((d) => d.id === id);

  const store = {
    mode: 'demo', demoPassword: DEMO_PASSWORD,
    // --- sign-in adapter (data/php-session-auth-guard) ---
    users,
    async findUserByLogin(login) { return users.find((u) => u.email === login) ?? null; },
    async findUserById(id) { return users.find((u) => u.id === id) ?? null; },
    async updatePasswordHash(id, h) { const u = users.find((x) => x.id === id); if (u) u.password_hash = h; },
    _attempts: [],
    async countAttempts(k, since) { return this._attempts.filter((a) => a.key === k && a.at >= since).length; },
    async recordAttempt(k, at) { this._attempts.push({ key: k, at }); },
    async clearAttempts(k) { this._attempts = this._attempts.filter((a) => a.key !== k); },
    async purgeAttempts(before) { this._attempts = this._attempts.filter((a) => a.at >= before); },
    // --- data ---
    async nameOf(id) { return nameOf(id); },
    demoAccounts() { return users.map((u) => ({ email: u.email, role: u.user_type, name: nameOf(u.id) })); },
    places: Object.entries(SITES).map(([k, [name, lat, lng]]) => ({ key: k, name, lat, lng, active: true })),
    async listRides(user) {
      const sc = rideScope(user); if (sc.none) return []; // closed by default: an unknown role lists nothing
      let r = rides;
      if (sc.user_id !== undefined) r = r.filter((x) => x.user_id === sc.user_id);
      else if (sc.driver_id !== undefined) r = r.filter((x) => x.driver_id === sc.driver_id);
      return r.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => ({ ...x, requester: nameOf(x.user_id), driver_name: x.driver_id ? nameOf(x.driver_id) : null }));
    },
    async getRide(id) { const x = rides.find((r) => r.id === id); return x ? { ...x, requester: nameOf(x.user_id), driver_name: x.driver_id ? nameOf(x.driver_id) : null } : null; },
    async rideEvents(id) { return events.filter((e) => e.ride_id === id).map((e) => ({ ...e, actor: nameOf(e.actor_id) })); },
    async createRide(user, v) {
      const id = nid('r');
      const km = v.destination_latitude != null && v.destination_longitude != null ? distanceKm(v.pickup_latitude, v.pickup_longitude, v.destination_latitude, v.destination_longitude) : null;
      const ride = { id, user_id: user.id, driver_id: null, kind: 'people', items: null, cost_centre: null, ...v, status: 'pending', distance_text: v.distance_text ?? (km == null ? null : `${km} km (straight line)`), duration_text: v.duration_text ?? null, scheduled_status: null, rejection_reason: null, approved_by: null, approved_at: null, created_at: now(), accepted_at: null, completed_at: null, cancelled_at: null };
      rides.push(ride); event(id, user.id, 'requested'); return ride;
    },
    async listPlaces(all = false) { return all ? store.places.map((p) => ({ ...p })) : store.places.filter((p) => p.active !== false); },
    async savePlace(id, v) {
      let p = id ? store.places.find((x) => x.key === id) : null;
      if (id && !p) return null;
      if (!p) { p = { key: nid('p') }; store.places.push(p); }
      Object.assign(p, { name: v.name, lat: v.lat, lng: v.lng, active: v.active !== false }); return { ...p };
    },
    async anonymiseRides(ids) {
      let n = 0; for (const r of rides) if (ids.includes(r.id)) { Object.assign(r, { pickup_address: '[removed]', destination_address: '[removed]', purpose: null, rejection_reason: null, destination_latitude: null, destination_longitude: null, pickup_latitude: null, pickup_longitude: null, items: null, cost_centre: null }); n++; }
      for (const e of events) if (ids.includes(e.ride_id)) e.note = null;
      for (const m of tripMessages) if (ids.includes(m.ride_id)) m.text = '[removed]';
      for (let i = notices.length - 1; i >= 0; i--) if (ids.includes(notices[i].ride_id)) notices.splice(i, 1); // notices repeat the addresses
      return n;
    },
    async transition(ride, actor, action, to, extra = {}) {
      const r = rides.find((x) => x.id === ride.id); const stamp = now();
      // same guard as the live stores: the move only happens from the status the caller read, so two presses (or two
      // controllers) cannot both approve, or both assign a driver; and a driver who became busy meanwhile is refused
      const conflict = (m) => Object.assign(new Error(m), { code: 'CONFLICT' });
      if (!r || r.status !== ride.status) throw conflict('This trip was changed by someone else.');
      if (action === 'assign' && (!dr(extra.driver_id)?.is_available || rides.some((x) => x.driver_id === extra.driver_id && BUSY.includes(x.status)))) throw conflict('That driver is not free.');
      r.status = to;
      if (action === 'approve') { r.approved_by = actor.id; r.approved_at = stamp; }
      if (action === 'reject') r.rejection_reason = extra.reason;
      if (action === 'assign') { r.driver_id = extra.driver_id; r.accepted_at = stamp; }
      if (action === 'unassign' || action === 'decline') r.driver_id = null;
      if (action === 'complete') r.completed_at = stamp;
      if (action === 'cancel') r.cancelled_at = stamp;
      event(r.id, actor.id, action, extra.reason ?? (extra.driver_id ? nameOf(extra.driver_id) : null));
      return { ...r, requester: nameOf(r.user_id), driver_name: r.driver_id ? nameOf(r.driver_id) : null };
    },
    async contactOf(id) { const u = users.find((x) => x.id === id); return u ? { name: nameOf(id), email: u.email, phone: u.phone ?? null } : null; },
    async addNotice(user_id, ride_id, text) { notices.push({ id: nid('n'), user_id, ride_id, text, created_at: now(), read_at: null }); },
    async listNotices(user_id) { return notices.filter((n) => n.user_id === user_id).slice(-20).reverse(); },
    async markNoticesRead(user_id, ride_id = null) { for (const n of notices) if (n.user_id === user_id && !n.read_at && (!ride_id || n.ride_id === ride_id)) n.read_at = now(); },
    async unreadNotices(user_id) { return notices.filter((n) => n.user_id === user_id && !n.read_at).length; },
    // trip messages: a short thread on each trip for the people on it (database/supabase/003_trip_messages.sql)
    async addTripMessage(ride_id, author_id, text) { const m = { id: ++seq, ride_id, author_id, text, created_at: now() }; tripMessages.push(m); return { ...m, author: nameOf(author_id) }; },
    async listTripMessages(ride_id, limit = 200) { return tripMessages.filter((m) => m.ride_id === ride_id).slice(-limit).map((m) => ({ ...m, author: nameOf(m.author_id) })); },
    async countTripMessages(ride_id) { return tripMessages.filter((m) => m.ride_id === ride_id).length; },
    async userIdsOfType(types) { return users.filter((u) => types.includes(u.user_type)).map((u) => u.id); },
    async findDriverByReg(reg) { const d = drivers.find((x) => x.registration_number === reg); return d ? { ...d } : null; },
    async listDrivers() { return drivers.map((d) => ({ ...d })); },
    async getDriver(id) { const d = dr(id); return d ? { ...d } : null; },
    async setDriverLocation(id, lat, lng) { const d = dr(id); d.current_latitude = lat; d.current_longitude = lng; d.location_at = now(); },
    async setDriverAvailable(id, on) { dr(id).is_available = !!on; },
    async driverBusy(id) { return rides.some((r) => r.driver_id === id && BUSY.includes(r.status)); },
    async seedSampleRides() {
      const a = await store.createRide(users[0], { pickup_address: SITES.gate[0], pickup_latitude: SITES.gate[1], pickup_longitude: SITES.gate[2], destination_address: SITES.shaft[0], destination_latitude: SITES.shaft[1], destination_longitude: SITES.shaft[2], purpose: 'Demo: team to shaft', vehicle_type: 'Minibus', passenger_count: 6, scheduled_at: null });
      const b = await store.createRide(users[1], { pickup_address: SITES.depot[0], pickup_latitude: SITES.depot[1], pickup_longitude: SITES.depot[2], destination_address: SITES.hostel[0], destination_latitude: SITES.hostel[1], destination_longitude: SITES.hostel[2], purpose: 'Demo: parts to hostel store', vehicle_type: 'Bakkie', passenger_count: 1, scheduled_at: null });
      await store.transition(b, users[2], 'approve', 'approved');
    },
    publicUser,
  };
  await store.seedSampleRides();
  return store;
}
