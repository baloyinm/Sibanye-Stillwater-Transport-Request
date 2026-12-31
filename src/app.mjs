// Request handling: pure functions of (store, request). server.mjs only wires them to HTTP.
import * as guard from '../lib/data/php-session-auth-guard/node/auth_guard.mjs';
import { distanceKm } from '../lib/business/geo-distance-rule/geoDistance.mjs';
import { inRange, summarise, toCsv } from './reports.mjs';
import { LABELS, allowedActions, validateNewRide, buildActions, workOrder, canSeeRide as canSee, dutyConflict } from './workflow.mjs';
import { loadSettings, publicSettings } from './settings.mjs';
import { roadRoute } from '../lib/routing.mjs';
import { timingSafeEqual } from 'node:crypto';
import { createMessenger } from './messaging.mjs';
import { RECORDED } from './providers.mjs';
import { loadOrg } from './org.mjs';
import { tripSheetHtml } from './documents.mjs';
import { listGuide, guideFile } from './guide.mjs';

const AUTH = { login_col: 'email', password_col: 'password_hash', role_col: 'user_type', status_col: '', public_fields: ['id', 'email', 'user_type'] };
const json = (status, body, extra = {}) => ({ status, body, ...extra });

export function createApp(store, cfg = {}, fetchFn = fetch) {
  const settings = cfg.settings ?? loadSettings({});
  const ACTIONS = buildActions(settings);
  const view = (store, user, ride, events = null) => ({ ...ride, label: LABELS[ride.status], actions: allowedActions(user, ride, ACTIONS, events) });
  const org = cfg.org ?? loadOrg(cfg.env ?? process.env);
  const messenger = settings.notify === 'messages' ? (cfg.messenger ?? createMessenger({ org, env: cfg.env ?? process.env })) : null;
  const notify = async (userId, rideId, text) => {
    if (!userId || settings.notify === 'off') return;
    await store.addNotice(userId, rideId, text);
    if (messenger) { try { const c = await store.contactOf(userId); if (c) await messenger.send(c, { title: 'Transport trip update', text, reference: rideId }); } catch (e) { console.warn('message not sent:', e.message); } }
  };
  // Trip messages: the people on a trip (requester, controller, assigned driver; supervisor too) write to each other inside the
  // app. The others are told with a notice that names the trip and the writer but never carries the words; the same short line
  // goes by email or SMS when NOTIFY=messages, so what was written stays behind the sign-in.
  const MAX_TEXT = 1000, MAX_PER_TRIP = 200, SAME_WITHIN_MS = 30000;
  const threadOf = async (ride) => {
    if (settings.tripMessages !== 'on') return { messages: null, messagesNote: 'Trip messages are switched off.' };
    try { return { messages: (await store.listTripMessages(ride.id)).map(({ id, author_id, author, text, created_at }) => ({ id, author_id, author, text, created_at })), canWrite: ride.pickup_address !== '[removed]' }; }
    catch (e) { if (e.code === 'NOT_SET_UP') return { messages: null, messagesNote: 'Trip messages are not set up on this server yet.' }; throw e; }
  };
  const ROLE_WORD = { user: 'the requester', admin: 'the controller', supervisor: 'the supervisor', driver: 'the driver' };
  const partiesOf = async (ride, author) => {
    const ids = new Map(); // id -> role word
    if (ride.user_id) ids.set(ride.user_id, ROLE_WORD.user);
    if (ride.driver_id) ids.set(ride.driver_id, ROLE_WORD.driver);
    if (author.user_type !== 'admin') for (const id of await store.userIdsOfType(['admin'])) ids.set(id, ROLE_WORD.admin);
    if (settings.approvalChain === 'two' && ride.status === 'pending' && author.user_type !== 'supervisor') for (const id of await store.userIdsOfType(['supervisor'])) ids.set(id, ROLE_WORD.supervisor);
    ids.delete(author.id);
    return ids;
  };
  const postTripMessage = async (ride, user, me, b, reply) => {
    const text = String(b.text ?? '').replace(/\r\n?/g, '\n').trim();
    if (!text) return reply(422, { errors: { text: 'Write a message before you send it.' } });
    if (text.length > MAX_TEXT) return reply(422, { errors: { text: `Keep the message under ${MAX_TEXT} characters.` } });
    if (ride.pickup_address === '[removed]') return reply(409, { error: 'This trip was closed and its details removed, so no new messages can be added.' });
    let last; let count;
    try { [last] = (await store.listTripMessages(ride.id, 1)); count = await store.countTripMessages(ride.id); }
    catch (e) { if (e.code === 'NOT_SET_UP') return reply(503, { error: 'Trip messages are not set up on this server yet. Ask the controller.' }); throw e; }
    // a second press of Send (same writer, same words, within 30 seconds) returns the first message instead of a copy
    if (last && last.author_id === user.id && last.text === text && Date.now() - Date.parse(last.created_at) < SAME_WITHIN_MS) {
      return reply(200, { message: last, duplicate: true, told: [], notified: false });
    }
    if (count >= MAX_PER_TRIP) return reply(409, { error: `This trip already has ${MAX_PER_TRIP} messages. Phone the controller instead.` });
    const message = await store.addTripMessage(ride.id, user.id, text);
    const parties = await partiesOf(ride, user);
    for (const id of parties.keys()) await notify(id, ride.id, `New message from ${me.name} on the trip from ${ride.pickup_address} to ${ride.destination_address}. Open the trip to read it.`);
    return reply(201, { message, told: [...new Set(parties.values())], notified: settings.notify !== 'off' });
  };
  // Hand-off notices (rule W2): when a step leaves the next move to a role rather than one person, everyone in that role is told
  // (never the person who acted). Requester and driver notices stay as they were; these only add the controller / supervisor side.
  const notifyRole = async (types, rideId, text, exceptId) => {
    if (settings.notify === 'off') return [];
    const ids = (await store.userIdsOfType(types)).filter((id) => id !== exceptId);
    for (const id of ids) await notify(id, rideId, text);
    return ids;
  };
  const tripWords = (ride) => `the trip from ${ride.pickup_address} to ${ride.destination_address}`;
  const handOff = async (action, ride, actor, actorName) => {
    const two = settings.approvalChain === 'two';
    const T = {
      request: two ? [['supervisor'], `New trip request from ${actorName}: ${tripWords(ride)} waits for your endorsement.`]
        : [['admin'], `New trip request from ${actorName}: ${tripWords(ride)} waits for your approval.`],
      endorse: [['admin'], `${actorName} endorsed ${tripWords(ride)}. It waits for your approval.`],
      decline: [['admin'], `${actorName} declined ${tripWords(ride)}. It needs another driver.`],
      cancel: actor.user_type === 'user' ? [['admin'], `${actorName} cancelled ${tripWords(ride)}. Nothing more is needed.`] : null,
    }[action];
    return T ? notifyRole(T[0], ride.id, T[1], actor.id) : [];
  };
  const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
  const sessions = store.sessionStore ?? guard.memorySessionStore();
  const auth = { ...AUTH, allowed_origins: cfg.allowedOrigins ?? [] };
  const deps = { store: sessions };

  return async function handle(req) { // req: { method, path, query, headers, body, https, ip }
    if (req.method === 'POST' && req.path === '/api/tracker/position') { // vehicle trackers: no session, a shared token instead (Q7)
      if (settings.tracking !== 'tracker') return { status: 404, body: { error: 'Not found.' } };
      const tok = (req.headers ?? {})['x-tracker-token'];
      if (!tok || !safeEq(tok, settings.trackerToken)) return { status: 401, body: { error: 'Tracker token not accepted.' } };
      const t = req.body ?? {}; const d = await store.findDriverByReg(String(t.registration_number ?? ''));
      if (!d) return { status: 404, body: { error: 'No vehicle with that registration.' } };
      if (distanceKm(Number(t.latitude), Number(t.longitude), 0, 0) === null) return { status: 422, body: { error: 'That map position is not valid.' } };
      await store.setDriverLocation(d.id, Number(t.latitude), Number(t.longitude)); return { status: 200, body: { ok: true } };
    }
    const session = await guard.startSession(req, auth, deps);
    const cookie = () => session.setCookie;
    const reply = (status, body) => ({ status, body, setCookie: cookie() });
    if (!guard.originOk(req, auth)) return reply(403, { error: 'This request came from another site and was refused.' });
    const { method, path } = req; const b = req.body ?? {};

    if (method === 'POST' && path === '/api/login') {
      const r = await guard.login(session, store, b.email, b.password, auth, deps, req.ip ?? '');
      if (r.error === 'throttled') return reply(429, { error: 'Too many tries. Wait 15 minutes and try again.' });
      if (r.error) return reply(401, { error: 'That email or password is not right.' });
      return reply(200, { user: { ...r.user, name: await store.nameOf(r.user.id) }, mode: store.mode, settings: publicSettings(settings) });
    }
    // One-tap demo sign-in: the shared demo password stays on the server. On the hosted demo (supabase store) it is the host setting DEMO_LOGIN_PASSWORD and
    // the switch DEMO_LOGIN_ENABLED must be on; the in-memory local demo (tests, laptop) has its own made-up one.
    const demoPassword = () => { if (store.mode !== 'demo') return undefined; if (store.backend === 'supabase') { const e = process.env; return /^(1|true|yes|on)$/i.test(e.DEMO_LOGIN_ENABLED ?? '') ? (e.DEMO_LOGIN_PASSWORD || undefined) : undefined; } return store.demoPassword; };
    if (method === 'GET' && path === '/api/mode') return reply(200, { mode: store.mode, settings: publicSettings(settings), demoAccounts: demoPassword() ? store.demoAccounts() : undefined });
    if (method === 'POST' && path === '/api/demo-login') {
      const pw = demoPassword(); const acct = pw ? store.demoAccounts().find((a) => a.email === b.email) : null;
      if (!acct) return reply(404, { error: pw ? 'That sample account is not available. Choose another one.' : 'Sample accounts are switched off on this site.' });
      const r = await guard.login(session, store, acct.email, pw, auth, deps, req.ip ?? '');
      if (r.error === 'throttled') return reply(429, { error: 'Too many tries. Wait 15 minutes and try again.' });
      if (r.error) return reply(401, { error: 'We could not sign you in with that sample account just now. Please try again in a minute.' });
      return reply(200, { user: { ...r.user, name: await store.nameOf(r.user.id) }, mode: store.mode, settings: publicSettings(settings) });
    }
    if (method === 'POST' && path === '/api/logout') { await guard.logout(session, auth, deps); return reply(200, { ok: true }); }

    const user = await guard.user(session, store, auth);
    // Signed out is a normal answer for /api/me (no 401, so the sign-in page opens without an error in the browser console).
    if (!user && method === 'GET' && path === '/api/me') return reply(200, { user: null, mode: store.mode });
    if (!user) return reply(401, { error: 'Sign in to continue.' });
    const roleIs = (...r) => guard.roleStatus(user, r, auth) === 200;
    const me = { id: user.id, email: user.email, user_type: user.user_type, name: await store.nameOf(user.id) };

    if (method === 'GET' && path === '/api/notices') {
      if (settings.notify === 'off') return reply(200, { notices: [], unread: 0 });
      return reply(200, { notices: await store.listNotices(user.id), unread: await store.unreadNotices(user.id) });
    }
    if (method === 'POST' && path === '/api/notices/read') {
      const rideId = b.ride_id == null || b.ride_id === '' ? null : String(b.ride_id);
      if (rideId && !/^[\w-]{1,64}$/.test(rideId)) return reply(422, { errors: { ride_id: 'That trip reference is not valid.' } });
      await store.markNoticesRead(user.id, rideId); return reply(200, { ok: true });
    }
    if (method === 'GET' && path === '/api/guide') return reply(200, { files: listGuide(cfg.guideDir) });
    if (method === 'GET' && /^\/api\/guide\/\w[\w.-]*$/.test(path)) { const f = guideFile(cfg.guideDir, path.split('/')[3]); return f ? { status: 200, file: f, setCookie: cookie() } : reply(404, { error: 'That document was not found.' }); }
    if (method === 'GET' && path === '/api/outbox') {
      if (!roleIs('admin')) return reply(403, { error: 'Only the controller can see the message log.' });
      return reply(200, { enabled: !!messenger, line: messenger?.startupLine() ?? null, entries: (messenger?.outbox ?? []).slice(-50).reverse().map((e) => ({ at: e.at, channel: e.channel, mode: e.mode, action: e.action, outcome: e.outcome, reason: e.reason, redirected: e.redirectedTo.length > 0, recorded: e.providerId === RECORDED })), providers: { email: settings.emailProvider, sms: settings.smsProvider } });
    }
    if (method === 'GET' && path === '/api/me') return reply(200, { user: me, mode: store.mode });
    if (method === 'GET' && path === '/api/places') return reply(200, { places: await store.listPlaces(roleIs('admin') && req.query?.all === '1') });
    if (method === 'POST' && (path === '/api/places' || /^\/api\/places\/[\w-]+$/.test(path))) {
      if (!roleIs('admin')) return reply(403, { error: 'Only the controller can change places.' });
      const errors = {}; const name = String(b.name ?? '').trim(); const lat = Number(b.lat), lng = Number(b.lng);
      if (!name) errors.name = 'Enter the place name.'; else if (name.length > 120) errors.name = 'Keep the name under 120 characters.';
      if (b.lat === '' || b.lat == null || !Number.isFinite(lat) || lat < -90 || lat > 90) errors.lat = 'Enter a latitude between -90 and 90.';
      if (b.lng === '' || b.lng == null || !Number.isFinite(lng) || lng < -180 || lng > 180) errors.lng = 'Enter a longitude between -180 and 180.';
      if (Object.keys(errors).length) return reply(422, { errors });
      const saved = await store.savePlace(path === '/api/places' ? null : path.split('/')[3], { name, lat, lng, active: b.active !== false });
      return saved ? reply(path === '/api/places' ? 201 : 200, { place: saved }) : reply(404, { error: 'That place was not found.' });
    }
    if (method === 'GET' && (path === '/api/reports/summary' || path === '/api/reports/trips.csv')) {
      // The supervisor may view the summary (read only); the trip list download and the message log stay with the controller.
      const csv = path.endsWith('.csv');
      if (!(csv ? roleIs('admin') : roleIs('admin', 'supervisor'))) return reply(403, { error: csv ? 'Only the controller can download trips.' : 'Only the controller and supervisor can see reports.' });
      for (const k of ['from', 'to']) if (req.query?.[k] && Number.isNaN(Date.parse(req.query[k]))) return reply(422, { errors: { [k]: 'Enter a valid date.' } });
      const rides = inRange(await store.listRides(user, { report: true, from: req.query?.from, to: req.query?.to }), req.query?.from, req.query?.to);
      return csv ? { status: 200, csv: toCsv(rides), setCookie: cookie() } : reply(200, { summary: summarise(rides) });
    }

    if (method === 'GET' && path === '/api/rides') {
      const rides = await store.listRides(user);
      return reply(200, { rides: workOrder(rides.map((r) => view(store, user, r))) });
    }
    if (method === 'POST' && path === '/api/rides') {
      if (!roleIs('user')) return reply(403, { error: 'Only a requester can ask for a trip.' });
      const v = validateNewRide(b, Date.now(), settings);
      if (v.errors) return reply(422, { errors: v.errors });
      if (settings.routing === 'road' && v.value.pickup_latitude != null && v.value.destination_latitude != null) {
        const rr = await roadRoute(settings.routingUrl, { lat: v.value.pickup_latitude, lng: v.value.pickup_longitude }, { lat: v.value.destination_latitude, lng: v.value.destination_longitude }, fetchFn);
        if (rr) { v.value.distance_text = `${rr.km} km (by road)`; v.value.duration_text = `${rr.minutes} min`; }
      }
      const ride = await store.createRide(user, v.value);
      await notify(user.id, ride.id, 'Your trip request was sent. You will be told when it is decided.');
      await handOff('request', ride, user, me.name);
      return reply(201, { ride: view(store, user, ride) });
    }
    if (method === 'GET' && path === '/api/drivers') {
      if (!roleIs('admin')) return reply(403, { error: 'Only the controller can see all drivers.' });
      let ride = null; if (req.query?.ride) ride = await store.getRide(req.query.ride);
      const list = [];
      for (const d of await store.listDrivers()) {
        const busy = await store.driverBusy(d.id);
        const km = ride ? distanceKm(d.current_latitude, d.current_longitude, ride.pickup_latitude, ride.pickup_longitude) : null;
        list.push({ id: d.id, name: await store.nameOf(d.id), car_type: d.car_type, registration_number: d.registration_number, is_available: d.is_available && !busy, busy, km_to_pickup: km });
      }
      list.sort((a, c) => (c.is_available - a.is_available) || ((a.km_to_pickup ?? 1e9) - (c.km_to_pickup ?? 1e9)));
      return reply(200, { drivers: list });
    }
    if (method === 'POST' && path === '/api/driver/location') {
      if (!roleIs('driver')) return reply(403, { error: 'Only drivers share a position.' });
      const lat = Number(b.latitude), lng = Number(b.longitude);
      if (distanceKm(lat, lng, 0, 0) === null) return reply(422, { error: 'That map position is not valid.' });
      await store.setDriverLocation(user.id, lat, lng); return reply(200, { ok: true });
    }
    if (method === 'POST' && path === '/api/driver/available') {
      if (!roleIs('driver')) return reply(403, { error: 'Only drivers set availability.' });
      await store.setDriverAvailable(user.id, !!b.available); return reply(200, { ok: true });
    }

    let m = path.match(/^\/api\/rides\/([\w-]+)$/);
    if (method === 'GET' && m) {
      const ride = await store.getRide(m[1]);
      if (!ride || !canSee(user, ride)) return reply(404, { error: 'That trip was not found.' });
      const d = ride.driver_id ? await store.getDriver(ride.driver_id) : null;
      const track = d && ['assigned', 'in_progress'].includes(ride.status) ? {
        driver_latitude: d.current_latitude, driver_longitude: d.current_longitude, updated_at: d.location_at ?? null,
        km_to_pickup: distanceKm(d.current_latitude, d.current_longitude, ride.pickup_latitude, ride.pickup_longitude),
        km_to_destination: distanceKm(d.current_latitude, d.current_longitude, ride.destination_latitude, ride.destination_longitude),
        vehicle: `${d.car_type ?? ''} ${d.registration_number ?? ''}`.trim() } : null;
      const events = await store.rideEvents(ride.id);
      return reply(200, { ride: view(store, user, ride, events), events, track, ...(await threadOf(ride)) });
    }
    m = path.match(/^\/api\/rides\/([\w-]+)\/messages$/);
    if (m && (method === 'GET' || method === 'POST')) {
      if (settings.tripMessages !== 'on') return reply(404, { error: 'Trip messages are switched off.' });
      const ride = await store.getRide(m[1]);
      if (!ride || !canSee(user, ride)) return reply(404, { error: 'That trip was not found.' });
      if (method === 'GET') return reply(200, await threadOf(ride));
      return postTripMessage(ride, user, me, b, reply);
    }
    m = path.match(/^\/api\/rides\/([\w-]+)\/sheet$/);
    if (method === 'GET' && m) {
      const ride = await store.getRide(m[1]);
      if (!ride || !canSee(user, ride)) return reply(404, { error: 'That trip was not found.' });
      return { status: 200, html: tripSheetHtml(ride, await store.rideEvents(ride.id), org), setCookie: cookie() };
    }
    m = path.match(/^\/api\/rides\/([\w-]+)\/(\w+)$/);
    if (method === 'POST' && m && ACTIONS[m[2]]) {
      const ride = await store.getRide(m[1]); const action = m[2]; const a = ACTIONS[action];
      if (!ride || !canSee(user, ride)) return reply(404, { error: 'That trip was not found.' });
      if (!a.from.includes(ride.status)) return reply(409, { error: `This trip is "${LABELS[ride.status]}", so that step is not available.` });
      const duty = dutyConflict(user, ride, action, await store.rideEvents(ride.id));
      if (duty) return reply(403, { error: duty });
      if (!allowedActions(user, ride, ACTIONS).includes(action)) return reply(403, { error: 'You do not have permission for that step on this trip.' });
      const extra = {};
      if (a.needs === 'reason') { extra.reason = String(b.reason ?? '').trim(); if (!extra.reason) return reply(422, { errors: { reason: 'Say why it is rejected so the requester knows.' } }); if (extra.reason.length > 300) return reply(422, { errors: { reason: 'Keep the reason under 300 characters.' } }); }
      if (a.needs === 'driver_id') {
        const d = await store.getDriver(String(b.driver_id ?? ''));
        if (!d) return reply(422, { errors: { driver_id: 'Choose a driver.' } });
        if (!d.is_available || await store.driverBusy(d.id)) return reply(409, { error: 'That driver is not free. Choose another.' });
        extra.driver_id = d.id;
      }
      let updated; try { updated = await store.transition(ride, user, action, a.to, extra); } catch (e) { if (e.code === 'CONFLICT') return reply(409, { error: e.message + ' Refresh and try again.' }); throw e; }
      const NOTE = { endorse: 'was endorsed by the supervisor and waits for the controller', approve: 'was approved', reject: `was rejected: ${extra.reason ?? ''}`, assign: settings.driverAccept === 'accept' ? 'was offered to a driver' : 'has a driver', accept: 'was accepted by the driver', decline: 'was declined by the driver, so it needs another driver', unassign: 'lost its driver and needs another', start: 'is on the way', complete: 'is complete', cancel: 'was cancelled' };
      const what = `Your trip from ${ride.pickup_address} to ${ride.destination_address}`;
      if (NOTE[action] && ride.user_id !== user.id) await notify(ride.user_id, ride.id, `${what} ${NOTE[action]}.`);
      if (['assign', 'unassign', 'cancel'].includes(action) && (extra.driver_id || ride.driver_id) && (extra.driver_id ?? ride.driver_id) !== user.id) await notify(extra.driver_id ?? ride.driver_id, ride.id, `Trip ${ride.pickup_address} to ${ride.destination_address}: ${action === 'assign' ? (settings.driverAccept === 'accept' ? 'please accept or decline it' : 'you are assigned') : 'you are no longer assigned'}.`);
      await handOff(action, ride, user, me.name);
      return reply(200, { ride: view(store, user, updated) });
    }
    return reply(404, { error: 'Not found.' });
  };
}
