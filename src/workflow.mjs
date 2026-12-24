// Pure rules for a transport request: who may do what, and what comes next. No database here.
import { checkItems } from './items.mjs';
import { wholeNumber } from './numbers.mjs';
export const STATUSES = ['pending', 'endorsed', 'approved', 'rejected', 'offered', 'assigned', 'in_progress', 'completed', 'cancelled'];
export const LABELS = { pending: 'Waiting for approval', endorsed: 'Endorsed, waiting for the controller', approved: 'Approved, needs a driver', rejected: 'Rejected', offered: 'Offered to the driver', assigned: 'Driver assigned', in_progress: 'On the way', completed: 'Completed', cancelled: 'Cancelled' };
export const BUSY = ['offered', 'assigned', 'in_progress'];

const DEFAULTS = { approvalChain: 'single', driverAccept: 'auto', placesMode: 'list', costCentre: 'off', vehicleTypes: ['Sedan', 'Bakkie', 'Minibus', 'Truck'], rotables: 'off' };

/** action -> { from, to, who: ['admin'|'supervisor'|'owner'|'driver'], needs? }. The table depends on two settings (Q1 and Q4). */
export function buildActions(settings = DEFAULTS) {
  const two = settings.approvalChain === 'two'; const accept = settings.driverAccept === 'accept';
  const A = {};
  if (two) {
    A.endorse = { from: ['pending'], to: 'endorsed', who: ['supervisor'] };
    A.approve = { from: ['endorsed'], to: 'approved', who: ['admin'] };
    A.reject = { from: ['pending', 'endorsed'], to: 'rejected', who: ['supervisor', 'admin'], needs: 'reason' };
  } else {
    A.approve = { from: ['pending'], to: 'approved', who: ['admin'] };
    A.reject = { from: ['pending'], to: 'rejected', who: ['admin'], needs: 'reason' };
  }
  A.assign = { from: ['approved'], to: accept ? 'offered' : 'assigned', who: ['admin'], needs: 'driver_id' };
  if (accept) {
    A.accept = { from: ['offered'], to: 'assigned', who: ['driver'] };
    A.decline = { from: ['offered'], to: 'approved', who: ['driver'] };
  }
  A.unassign = { from: accept ? ['offered', 'assigned'] : ['assigned'], to: 'approved', who: ['admin'] };
  A.start = { from: ['assigned'], to: 'in_progress', who: ['driver'] };
  A.complete = { from: ['in_progress'], to: 'completed', who: ['driver'] };
  A.cancel = { from: ['pending', 'endorsed', 'approved', 'offered', 'assigned'], to: 'cancelled', who: ['admin', 'owner'] };
  return A;
}
export const ACTIONS = buildActions();

/** Which trips a person may list and open. Closed by default (the read rule of business/object-access-policy-rule):
 *  controller and supervisor see every trip, a requester only their own, a driver only the trips given to them, and any
 *  other or unknown role (or a person with no id) sees nothing. The three stores and the trip page all use this. */
export const SEE_ALL = ['admin', 'supervisor'];
export function rideScope(user) {
  if (SEE_ALL.includes(user?.user_type)) return { all: true };
  if (user?.id == null || user.id === '') return { none: true };
  if (user.user_type === 'user') return { user_id: user.id };
  if (user.user_type === 'driver') return { driver_id: user.id };
  return { none: true };
}
export function canSeeRide(user, ride) {
  const s = rideScope(user);
  return !!ride && (!!s.all || (s.user_id !== undefined && ride.user_id === s.user_id) || (s.driver_id !== undefined && ride.driver_id === s.driver_id));
}

/** Separation of duties (business/approval-gate-chain-rule): the person who asked for a trip never decides it
 *  (endorse, approve or reject; they withdraw it with cancel), and in the two-step chain the person who endorsed a
 *  trip does not also approve it. events = the trip's history; without it only the first check runs.
 *  Returns the sentence to show when refused, or null. */
export const DECISIONS = ['endorse', 'approve', 'reject'];
export function dutyConflict(user, ride, action, events = null) {
  if (!DECISIONS.includes(action)) return null;
  if (user?.id == null || ride.user_id === user.id) return 'You asked for this trip, so someone else must decide it. Use Cancel to withdraw it.';
  if (action === 'approve' && (events ?? []).some((e) => e.type === 'endorse' && e.actor_id === user.id)) return 'You endorsed this trip, so another person must approve it.';
  return null;
}

/** Which actions this person may take on this ride right now (used for the buttons and for the server check).
 *  Pass the trip's events when you have them, so the endorser does not get an Approve button. */
export function allowedActions(user, ride, actions = ACTIONS, events = null) {
  const out = [];
  for (const [name, a] of Object.entries(actions)) {
    if (!a.from.includes(ride.status)) continue;
    if (dutyConflict(user, ride, name, events)) continue;
    const ok = a.who.some((w) => (w === 'admin' && user.user_type === 'admin') || (w === 'supervisor' && user.user_type === 'supervisor')
      || (w === 'owner' && ride.user_id === user.id && user.user_type === 'user')
      || (w === 'driver' && user.user_type === 'driver' && ride.driver_id === user.id));
    if (ok) out.push(name);
  }
  return out;
}

/** "My work" order (rule W3): trips that need this person now come first, late ones first, then by when they are due
 *  (as soon as possible = when asked); the rest keep their order (newest first). Adds needs_me and late to each trip. */
const WAITING = ['pending', 'endorsed', 'approved', 'offered', 'assigned'];
const ROUTINE = ['cancel', 'unassign']; // always possible, never "work"
export function workOrder(rides, now = Date.now()) {
  const due = (r) => Date.parse(r.scheduled_at ?? r.created_at) || 0;
  const out = rides.map((r, i) => ({ ...r, needs_me: (r.actions ?? []).some((a) => !ROUTINE.includes(a)), late: !!r.scheduled_at && WAITING.includes(r.status) && Date.parse(r.scheduled_at) < now, _i: i }));
  out.sort((a, b) => (b.needs_me - a.needs_me) || (a.needs_me ? (b.late - a.late) || (due(a) - due(b)) : a._i - b._i));
  return out.map(({ _i, ...r }) => r);
}

/** Check a new request body. Returns { value } or { errors: { field: 'what to do' } }. */
export function validateNewRide(b, now = Date.now(), settings = DEFAULTS) {
  const errors = {}; const v = {};
  const text = (k, max, req, label) => {
    const s = String(b[k] ?? '').trim();
    if (!s && req) errors[k] = `Enter ${label}.`;
    else if (s.length > max) errors[k] = `Keep ${label} under ${max} characters.`;
    v[k] = s || null;
  };
  v.kind = String(b.kind ?? 'people');
  if (!['people', 'parts'].includes(v.kind) || (v.kind === 'parts' && settings.rotables !== 'on')) errors.kind = 'Choose people or parts.';
  text('pickup_address', 300, true, 'where to pick up');
  text('destination_address', 300, true, 'where to go');
  text('purpose', 300, false, 'the reason for the trip');
  const free = settings.placesMode === 'free';
  const num = (k, lo, hi) => { if (b[k] === '' || b[k] == null) return null; const n = Number(b[k]); if (!Number.isFinite(n) || n < lo || n > hi) { errors[k] = 'Use a valid map position.'; return null; } return n; };
  v.pickup_latitude = num('pickup_latitude', -90, 90); v.pickup_longitude = num('pickup_longitude', -180, 180);
  v.destination_latitude = num('destination_latitude', -90, 90); v.destination_longitude = num('destination_longitude', -180, 180);
  if (!free && (v.pickup_latitude == null || v.pickup_longitude == null)) errors.pickup_latitude ??= 'Pick a pickup place from the list or enter its map position.';
  v.vehicle_type = String(b.vehicle_type ?? '').trim();
  if (!settings.vehicleTypes.includes(v.vehicle_type)) errors.vehicle_type = 'Choose a vehicle type.';
  if (v.kind === 'parts') {
    const c = checkItems(b.items);
    if (c.error) errors.items = c.error; else v.items = c.text;
    v.passenger_count = 0;
  } else {
    v.items = null; v.passenger_count = wholeNumber(b.passenger_count ?? 1);
    if (!Number.isInteger(v.passenger_count) || v.passenger_count < 1 || v.passenger_count > 60) errors.passenger_count = 'Enter 1 to 60 passengers.';
  }
  const cc = String(b.cost_centre ?? '').trim();
  if (settings.costCentre === 'off') v.cost_centre = null;
  else if (!cc && settings.costCentre === 'required') errors.cost_centre = 'Enter the cost centre this trip is charged to.';
  else if (cc.length > 50 || (cc && !/^[\w .\/-]+$/.test(cc))) errors.cost_centre = 'Use letters, numbers, spaces, dots, dashes or slashes (up to 50).';
  else v.cost_centre = cc || null;
  if (b.scheduled_at) {
    const t = Date.parse(b.scheduled_at);
    if (Number.isNaN(t)) errors.scheduled_at = 'Enter a valid date and time.';
    else if (t < now - 60000) errors.scheduled_at = 'Choose a time that has not passed.';
    else v.scheduled_at = new Date(t).toISOString();
  } else v.scheduled_at = null;
  return Object.keys(errors).length ? { errors } : { value: v };
}
