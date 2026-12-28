import { renderSignInShell, renderSiteHeader, renderSiteFooter, setFooterYear, SAMPLE_WORDS, sampleButtonName } from './sign-in-shell.mjs';
import { SHELL } from './sign-in-settings.mjs';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let me = null, mode = 'demo', timer = null, cfg = { vehicleTypes: ['Sedan', 'Bakkie', 'Minibus', 'Truck'], placesMode: 'list', costCentre: 'off', rotables: 'off' };
const api = async (path, method = 'GET', body) => {
  const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (r.status === 401 && me && path !== '/api/login') { me = null; clearInterval(timer); setTimeout(boot, 0); } return { ok: r.ok, status: r.status, ...j };
};
// Dates and times as people read them, in the operation's time zone: "24 Dec 2026, 09:20".
const WHEN = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// Round 42 (walk R4 item 38): every time is South African time, and says so.
const when = (s) => { const d = s ? new Date(s) : null; return d && !Number.isNaN(d.getTime()) ? WHEN.format(d).replace(' at ', ', ') + ' SAST' : ''; };
/** A real plural: "1 passenger", "2 passengers". */
const plural = (n, one, many = one + 's') => `${n} ${Number(n) === 1 ? one : many}`;
const LABEL = { endorse: 'Endorsed', accept: 'Accepted by driver', decline: 'Declined by driver', requested: 'Requested', approve: 'Approved', reject: 'Rejected', assign: 'Driver assigned', unassign: 'Driver removed', start: 'Trip started', complete: 'Trip completed', cancel: 'Cancelled' };
const BTN = { endorse: 'Endorse trip', accept: 'Accept this trip', decline: 'Decline this trip', approve: 'Approve trip', reject: 'Reject trip', assign: 'Assign a driver', unassign: 'Remove driver', start: 'Start the trip', complete: 'Mark trip complete', cancel: 'Cancel trip' };
const NEXT = { endorsed: { admin: 'Approve or reject this trip.', user: 'Endorsed. Waiting for the controller.', supervisor: 'Waiting for the controller.' }, offered: { driver: 'Accept or decline this trip.', user: 'Offered to a driver.', admin: 'Waiting for the driver to accept.' }, pending: { supervisor: 'Endorse or reject this trip.', admin: 'Approve or reject this trip.', user: 'Waiting for the controller to approve.' }, approved: { admin: 'Choose a driver for this trip.', user: 'Approved. Waiting for a driver.' }, assigned: { driver: 'Start the trip when you pick up.', user: 'A driver is assigned.', admin: 'Waiting for the driver to start.' }, in_progress: { driver: 'Mark complete when you arrive.', user: 'Your trip is on the way.', admin: 'Trip in progress.' } };
const chip = (r) => `<span class="chip ${r.status}">${esc(r.label)}</span>`;

async function boot() {
  // Library ui/demo-quick-login-panel 1.8.0: the demo people are a static file (public/demo-people.json, written at build time on the demo deployment), so the sign-in page
  // and its people are drawn at once while the server calls (/api/me, /api/mode: a cold function can take seconds) run in parallel and wake the function.
  const peopleP = fetch('/demo-people.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const meP = api('/api/me'), modeP = api('/api/mode');
  const people = await peopleP;
  let painted = false;
  if (Array.isArray(people) && people.length) { signIn({ demoAccounts: people }); painted = true; }
  const [m, r] = await Promise.all([modeP, meP]);
  mode = m.mode; cfg = m.settings ?? cfg;
  if (r.ok && r.user) { me = r.user; return draw(...parseHash()); }
  if (!painted) signIn(m);
}
// Signed out, only the sign-in page shows (library ui/white-label-ui-kit 1.32.0 sign-in shell); signed in, only the app, with the kit header and footer.
function showApp(on) {
  for (const id of ['top', 'app', 'foot']) $('#' + id).hidden = !on;
  if (on && !$('#foot').innerHTML) $('#foot').innerHTML = renderSiteFooter({ appName: SHELL.appName, footer: SHELL.footer });   // round 40: the kit footer (1.32.0)
  if (on) setFooterYear(document);
  $('#demo-banner').hidden = !on || mode !== 'demo';
  const si = $('#signin'); si.hidden = on; if (on) si.innerHTML = '';
}
const ROLE_WORD = { user: 'Requester', admin: 'Controller', driver: 'Driver', supervisor: 'Supervisor' };
function signIn(m, error = '') {
  showApp(false);
  const form = `${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}<form id="f"><label for="e">Email</label><input id="e" type="email" autocomplete="username" required>
  <label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required>
  <p><button class="primary" type="submit">Sign in</button></p></form>`;
  const people = m.demoAccounts ? `<ul class="si-sample-list">${m.demoAccounts.map((a) => `<li><button type="button" class="si-person" data-e="${esc(a.email)}" aria-label="${esc(sampleButtonName(`${a.name} ${ROLE_WORD[a.role] ?? ''}`, a.name))}"><strong>${esc(a.name)}</strong><span>${esc(ROLE_WORD[a.role] ?? '')}</span></button></li>`).join('')}</ul>` : '';
  const si = $('#signin');
  si.innerHTML = renderSignInShell({ ...SHELL, formHtml: form, sample: m.demoAccounts ? { html: people } : null });
  setFooterYear(si);
  document.querySelectorAll('[data-e]').forEach((b) => b.onclick = async () => { b.disabled = true; const r = await api('/api/demo-login', 'POST', { email: b.dataset.e }); b.disabled = false; if (!r.ok) return signIn(m, r.error); me = r.user; draw(...parseHash()); });
  $('#f').onsubmit = async (ev) => { ev.preventDefault(); const r = await api('/api/login', 'POST', { email: $('#e').value, password: $('#p').value }); if (!r.ok) return signIn(m, r.error); me = r.user; draw(...parseHash()); };
}
function parseHash() { const m = location.hash.match(/^#\/(new|trip|reports|places|guide)(?:\/([\w-]+))?$/); return m ? [m[1], m[2]] : ['list']; }
window.addEventListener('hashchange', () => { if (me) draw(...parseHash()); });
function render(view = 'list', id) {
  const h = ['new', 'reports', 'places', 'guide'].includes(view) ? '#/' + view : view === 'trip' ? '#/trip/' + id : '#/';
  if (location.hash === h || (h === '#/' && location.hash === '')) draw(view, id); else location.hash = h;
}
function draw(view = 'list', id) {
  clearInterval(timer); showApp(true);
  const role = ROLE_WORD[me.user_type];
  // Round 40 (TD2): the kit header after sign-in (ui/white-label-ui-kit 1.32.0): the current logo and name, Help, who is signed in, Sign out.
  $('#top').innerHTML = renderSiteHeader({ appName: SHELL.appName, logoSrc: SHELL.logoSrc, homeHref: '/', headerLinks: SHELL.headerLinks,
    actionsHtml: `<span id="who">${esc(me.name)} · ${esc(role)}</span><button class="link" id="out" type="button">Sign out</button>` });
  $('#out').onclick = async () => { clearInterval(timer); me = null; await api('/api/logout', 'POST'); boot(); };
  if (view === 'reports' && ['admin', 'supervisor'].includes(me.user_type)) return reportsPage(); if (view === 'places' && me.user_type === 'admin') return placesPage(); if (view === 'guide') return guidePage(); if (view === 'new') return newTrip(); if (view === 'trip') return tripPage(id); return list();
}
async function list() {
  const r = await api('/api/rides'); const rides = r.rides ?? [];
  const title = { user: 'My trips', admin: 'All trips', supervisor: 'All trips', driver: 'My assigned trips' }[me.user_type];
  const nr = await api('/api/notices'); const nt = nr.notices ?? []; const unreadTrips = new Set(nt.filter((n) => !n.read_at && n.ride_id).map((n) => n.ride_id));
  $('#app').innerHTML = `<h1 class="page-h">${title}</h1>${me.user_type === 'user' ? '<p><button type="button" class="primary" id="new">Request a trip</button></p>' : ''}
  <p class="row">${me.user_type === 'admin' ? '<button type="button" id="rep">Reports</button><button type="button" id="plc">Places</button>' : me.user_type === 'supervisor' ? '<button type="button" id="rep">Reports</button>' : ''}<button type="button" id="gd">User guide</button></p>
  ${me.user_type === 'driver' ? driverPanel() : ''}
  ${nt.length ? `<div class="card"><h2>Notices${nr.unread ? ` <span class="chip pending">${nr.unread} new</span>` : ''}</h2><ul class="plain notices">${nt.slice(0, 5).map((n) => `<li>${n.read_at ? '' : '<strong>New: </strong>'}${esc(n.text)} <span class="mut">${when(n.created_at)}</span>${n.ride_id ? ` <button type="button" class="link" data-id="${esc(n.ride_id)}">Open trip</button>` : ''}</li>`).join('')}</ul>${nr.unread ? '<p><button type="button" id="nr">Mark all notices as read</button></p>' : ''}</div>` : ''}
  ${rides.length ? rides.map((x, i) => `${i === 0 && x.needs_me ? `<h2 class="sect">Needs you now (${rides.filter((r) => r.needs_me).length})</h2>` : ''}${!x.needs_me && (i === 0 ? rides.length && me.user_type !== 'user' : rides[i - 1].needs_me) ? `<h2 class="sect">${i === 0 ? 'Nothing needs you now' : 'Other trips'}</h2>` : ''}<div class="card"><div class="row" style="justify-content:space-between"><strong>${esc(x.pickup_address)} to ${esc(x.destination_address)}</strong><span class="row">${x.late ? '<span class="chip rejected">Late</span>' : ''}${unreadTrips.has(x.id) ? '<span class="chip pending">New notice</span>' : ''}${chip(x)}</span></div>
    <div class="mut">${esc(x.requester)} · ${esc(x.vehicle_type)} · ${x.kind === 'parts' ? 'parts' : plural(x.passenger_count, 'passenger')}</div>
    <div class="mut">${x.scheduled_at ? 'For ' + when(x.scheduled_at) : 'As soon as possible'}${x.created_at ? ' · Requested ' + when(x.created_at) : ''}</div>
    ${x.needs_me && NEXT[x.status]?.[me.user_type] ? `<p class="mut">Next: ${esc(NEXT[x.status][me.user_type])}</p>` : ''}<p><button type="button" data-id="${esc(x.id)}" class="${x.needs_me ? 'primary' : ''}">Open trip</button></p></div>`).join('') : `<div class="card"><p>No trips yet.</p><p class="mut">${me.user_type === 'user' ? 'Choose "Request a trip" to ask for one.' : me.user_type === 'admin' ? 'New requests will appear here.' : 'Trips assigned to you will appear here.'}</p></div>`}`;
  $('#nr')?.addEventListener('click', async () => { await api('/api/notices/read', 'POST'); list(); });
  $('#new')?.addEventListener('click', () => render('new'));
  $('#gd')?.addEventListener('click', () => render('guide'));
  $('#rep')?.addEventListener('click', () => render('reports')); $('#plc')?.addEventListener('click', () => render('places'));
  document.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => render('trip', b.dataset.id));
  bindDriver(); if (me.user_type !== 'user' || rides.length) { clearInterval(timer); timer = setInterval(() => document.hidden || list(), 15000); };
}
function driverPanel() { return `<div class="card"><h2>My status</h2><div class="row"><button type="button" id="avail-on">I am available</button><button type="button" id="avail-off">I am off duty</button><button type="button" id="loc">Share my position</button></div><p id="drv-msg" class="mut"></p></div>`; }
function bindDriver() {
  if (me.user_type !== 'driver') return; const say = (t) => $('#drv-msg').textContent = t;
  $('#avail-on').onclick = async () => { await api('/api/driver/available', 'POST', { available: true }); say('Marked available.'); };
  $('#avail-off').onclick = async () => { await api('/api/driver/available', 'POST', { available: false }); say('Marked off duty.'); };
  $('#loc').onclick = () => { if (!navigator.geolocation) return say('This device cannot share a position.'); navigator.geolocation.getCurrentPosition(async (p) => { const r = await api('/api/driver/location', 'POST', { latitude: p.coords.latitude, longitude: p.coords.longitude }); say(r.ok ? 'Position shared.' : r.error); }, () => say('Allow location access in your browser, then try again.')); };
}
async function newTrip(errors = {}, v = {}) {
  const pl = (await api('/api/places')).places ?? [];
  const free = cfg.placesMode === 'free';
  const opt = (sel) => pl.map((p) => `<option value="${esc(p.key)}" ${sel === p.key ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const e = (k) => errors[k] ? `<div class="err" id="e-${k}">${esc(errors[k])}</div>` : '';
  const parts = v.kind === 'parts';
  $('#app').innerHTML = `<h1 class="page-h">Request a trip</h1><p class="mut">Step 1 of 2: tell us the trip. Step 2: ${cfg.approvalChain === 'two' ? 'the supervisor and then the controller approve it' : 'the controller approves it'}.</p>
  ${Object.keys(errors).length ? `<div class="err-sum" role="alert"><strong>Fix these to continue:</strong><ul>${Object.values(errors).map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
  <form id="f" class="card">
  ${cfg.rotables === 'on' ? `<label for="kd">What is moving</label><select id="kd"><option value="people" ${parts ? '' : 'selected'}>People</option><option value="parts" ${parts ? 'selected' : ''}>Parts</option></select>${e('kind')}` : ''}
  <label for="pk">Pick up from</label>${free ? `<input id="pk" value="${esc(v.pk ?? '')}" maxlength="300" autocomplete="off">` : `<select id="pk">${opt(v.pk)}</select>`}${e('pickup_latitude')}${e('pickup_address')}
  <label for="ds">Going to</label>${free ? `<input id="ds" value="${esc(v.ds ?? '')}" maxlength="300" autocomplete="off">` : `<select id="ds">${opt(v.ds ?? pl[1]?.key)}</select>`}${e('destination_address')}
  <label for="vt">Vehicle needed</label><select id="vt">${cfg.vehicleTypes.map((t) => `<option ${v.vt === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${e('vehicle_type')}
  ${parts ? partsRows(v.rows ?? [{}], e('items'))
    : `<label for="pc">Number of passengers</label><input id="pc" type="number" min="1" max="60" value="${esc(v.pc ?? 1)}" inputmode="numeric">${e('passenger_count')}`}
  ${cfg.costCentre !== 'off' ? `<label for="cc">Cost centre${cfg.costCentre === 'optional' ? ' (optional)' : ''}</label><input id="cc" value="${esc(v.cc ?? '')}" maxlength="50">${e('cost_centre')}` : ''}
  <label for="sa">When (leave empty for as soon as possible)</label><input id="sa" type="datetime-local" value="${esc(v.sa ?? '')}">${e('scheduled_at')}
  <label for="pu">Reason for the trip (optional)</label><input id="pu" value="${esc(v.pu ?? '')}" maxlength="300">
  <p class="row"><button type="submit" class="primary">Send request</button><button type="button" id="back">Back to my trips</button></p></form>`;
  $('#back').onclick = () => render();
  $('#kd')?.addEventListener('change', () => newTrip({}, { ...grab(), kind: $('#kd').value }));
  const grab = () => ({ kind: $('#kd')?.value ?? 'people', pk: $('#pk').value, ds: $('#ds').value, vt: $('#vt').value, pc: $('#pc')?.value, rows: [...document.querySelectorAll('[data-row]')].map((r) => ({ qty: r.querySelector('[name=q]').value, description: r.querySelector('[name=d]').value, ref: r.querySelector('[name=r]').value })), cc: $('#cc')?.value, sa: $('#sa').value, pu: $('#pu').value });
  $('#addp')?.addEventListener('click', () => { const f = grab(); newTrip({}, { ...f, rows: [...f.rows, {}] }).then(() => $(`#iq${f.rows.length}`)?.focus()); });
  document.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { const f = grab(); f.rows.splice(Number(b.dataset.rm), 1); newTrip({}, f); });
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault(); const form = grab(); const a = pl.find((p) => p.key === form.pk), d = pl.find((p) => p.key === form.ds);
    const body = { kind: form.kind, vehicle_type: form.vt, passenger_count: form.pc, items: form.kind === 'parts' ? form.rows : undefined, cost_centre: form.cc, scheduled_at: form.sa ? new Date(form.sa).toISOString() : '', purpose: form.pu };
    Object.assign(body, free ? { pickup_address: form.pk, destination_address: form.ds } : { pickup_address: a?.name, pickup_latitude: a?.lat, pickup_longitude: a?.lng, destination_address: d?.name, destination_latitude: d?.lat, destination_longitude: d?.lng });
    const r = await api('/api/rides', 'POST', body);
    if (!r.ok) return newTrip(r.errors ?? { vehicle_type: r.error }, form); render('trip', r.ride.id);
  };
}
// Parts list: one row per part (how many, which part, optional reference). Checked on the server by src/items.mjs.
function partsRows(rows, err) {
  return `<fieldset class="parts"><legend>Parts to move</legend><p class="mut">One row per part: how many, which part, and its reference if it has one.</p>
  ${rows.map((x, i) => `<div class="part-row" data-row="${i}"><div><label for="iq${i}">How many</label><input id="iq${i}" name="q" type="number" min="1" max="999" inputmode="numeric" value="${esc(x.qty ?? '')}"></div>
  <div><label for="id${i}">Part ${i + 1}</label><input id="id${i}" name="d" maxlength="100" autocomplete="off" value="${esc(x.description ?? '')}"></div>
  <div><label for="ir${i}">Reference (optional)</label><input id="ir${i}" name="r" maxlength="30" autocomplete="off" value="${esc(x.ref ?? '')}"></div>
  ${rows.length > 1 ? `<p><button type="button" class="link" data-rm="${i}">Remove part ${i + 1}</button></p>` : ''}</div>`).join('')}
  ${rows.length < 20 ? '<p><button type="button" id="addp">Add another part</button></p>' : '<p class="mut">20 parts is the most for one trip.</p>'}${err}</fieldset>`;
}
// What happened and who moves next, shown after a step (rule W4). Says nothing about messages being sent.
const DONE = { approve: 'Approved. Next: the controller assigns a driver.', endorse: 'Endorsed. Next: the controller approves or rejects it.', reject: 'Rejected with your reason. The trip is closed.', accept: 'Accepted. Next: you start the trip when you leave.', decline: 'Declined. Next: the controller assigns another driver.', unassign: 'Driver removed. Next: assign another driver.', start: 'Trip started. Next: mark it complete at the destination.', complete: 'Trip complete. Nothing more is needed.', cancel: 'Trip cancelled. Nothing more is needed.' };
function doneLine(a, status) { return a === 'assign' ? (status === 'offered' ? 'Offered to the driver. Next: the driver accepts or declines it.' : 'Driver assigned. Next: the driver starts the trip.') : DONE[a] ?? 'Done.'; }
async function tripPage(id, msg = '', errors = {}) {
  const r = await api('/api/rides/' + id); if (!r.ok) { $('#app').innerHTML = `<p class="err">${esc(r.error)}</p><button type="button" id="b">Back</button>`; $('#b').onclick = () => render(); return; }
  const x = r.ride, tr = r.track; const next = NEXT[x.status]?.[me.user_type];
  let drivers = [];
  if (x.actions.includes('assign')) drivers = (await api('/api/drivers?ride=' + id)).drivers ?? [];
  $('#app').innerHTML = `<p><button type="button" class="link" id="b">Back to trips</button></p>
  <div class="card"><h1 class="page-h">${esc(x.pickup_address)} to ${esc(x.destination_address)}</h1><p>${chip(x)}</p>
  ${next ? `<div class="next"><strong>Next step:</strong> ${esc(next)}</div>` : ''}
  ${msg ? `<p class="ok" role="status">${esc(msg)}</p>` : ''}${errors.error ? `<p class="err" role="alert">${esc(errors.error)}</p>` : ''}
  <dl><dt>Requested by</dt><dd>${esc(x.requester)}</dd><dt>Vehicle</dt><dd>${esc(x.vehicle_type)}${x.kind === 'parts' ? ', parts' : ', ' + plural(x.passenger_count, 'passenger')}</dd>${x.created_at ? `<dt>Requested</dt><dd>${when(x.created_at)}</dd>` : ''}${x.items ? `<dt>Parts</dt><dd>${esc(x.items).replace(/\n/g, '<br>')}</dd>` : ''}${x.cost_centre ? `<dt>Cost centre</dt><dd>${esc(x.cost_centre)}</dd>` : ''}
  ${x.scheduled_at ? `<dt>When</dt><dd>${when(x.scheduled_at)}</dd>` : ''}${x.purpose ? `<dt>Reason</dt><dd>${esc(x.purpose)}</dd>` : ''}${x.distance_text ? `<dt>Distance</dt><dd>${esc(x.distance_text)}${x.duration_text ? ', about ' + esc(x.duration_text) : ''}</dd>` : ''}
  ${x.driver_name ? `<dt>Driver</dt><dd>${esc(x.driver_name)}</dd>` : ''}${x.rejection_reason ? `<dt>Rejected because</dt><dd>${esc(x.rejection_reason)}</dd>` : ''}</dl>
  ${tr ? `<div class="card"><h2>Live position</h2><p>${tr.km_to_pickup != null ? `Driver is ${tr.km_to_pickup} km from pickup, ${tr.km_to_destination} km from the destination (straight line).` : 'Waiting for the driver to share a position.'}</p><p class="mut">${esc(tr.vehicle)}${tr.updated_at ? ' · updated ' + when(tr.updated_at) : ''}</p></div>` : ''}
  ${x.actions.includes('reject') ? `<label for="rs">Reason for rejecting</label><input id="rs" maxlength="300">${errors.reason ? `<div class="err">${esc(errors.reason)}</div>` : ''}` : ''}
  ${x.actions.includes('assign') ? `<label for="dv">Driver (nearest free first)</label><select id="dv">${drivers.map((d) => `<option value="${esc(d.id)}" ${d.is_available ? '' : 'disabled'}>${esc(d.name)} · ${esc(d.car_type)}${d.km_to_pickup != null ? ' · ' + d.km_to_pickup + ' km away' : ''}${d.is_available ? '' : d.busy ? ' (on a trip)' : ' (off duty)'}</option>`).join('')}</select>` : ''}
  <p class="row">${x.actions.map((a) => `<button type="button" data-a="${a}" class="${['approve', 'endorse', 'accept', 'assign', 'start', 'complete'].includes(a) ? 'primary' : ''}">${BTN[a]}</button>`).join('')}</p></div>
  ${threadCard(r)}
  <div class="card"><h2>History</h2><p><a class="btn" href="/api/rides/${esc(id)}/sheet" target="_blank" rel="noopener">Print trip sheet</a></p><ol class="tl">${r.events.map((e) => `<li>${esc(LABEL[e.type] ?? e.type)} by ${esc(e.actor)}${e.note ? ' (' + esc(e.note) + ')' : ''} <span class="mut">${when(e.at)}</span></li>`).join('')}</ol></div>`;
  $('#b').onclick = () => render();
  bindThread(id, msg);
  api('/api/notices/read', 'POST', { ride_id: id }); // opening the trip reads its notices
  document.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
    const a = b.dataset.a; const body = a === 'reject' ? { reason: $('#rs').value } : a === 'assign' ? { driver_id: $('#dv').value } : {};
    if (a === 'cancel' && !confirm('Cancel this trip? This cannot be undone.')) return;
    const all = [...document.querySelectorAll('[data-a]')]; all.forEach((x) => { x.disabled = true; }); b.textContent = 'Saving…'; // one press, busy state (rule W4)
    const res = await api(`/api/rides/${id}/${a}`, 'POST', body);
    tripPage(id, res.ok ? doneLine(a, res.ride?.status) : '', res.ok ? {} : { ...(res.errors ?? {}), error: res.error });
  });
  // refresh for live position and new messages, but never while a message is being written
  const typing = () => !!$('#mt')?.value || document.activeElement?.id === 'mt';
  if (!['completed', 'rejected', 'cancelled'].includes(x.status)) { clearInterval(timer); timer = setInterval(() => document.hidden || typing() || tripPage(id, msg), ['assigned', 'in_progress'].includes(x.status) ? 10000 : 20000); };
}
// Trip messages: the people on this trip write to each other here. The others get a notice that does not carry the words.
function threadCard(r, err = '') {
  if (r.messages === null || r.messages === undefined) return r.messagesNote ? `<div class="card"><h2>Messages</h2><p class="mut">${esc(r.messagesNote)}</p></div>` : '';
  const list = r.messages.length ? `<ol class="plain thread">${r.messages.map((m) => `<li class="${m.author_id === me.id ? 'mine' : ''}"><div class="mut"><strong>${esc(m.author_id === me.id ? 'You' : m.author)}</strong> · ${when(m.created_at)}</div><p>${esc(m.text).replace(/\n/g, '<br>')}</p></li>`).join('')}</ol>`
    : '<p class="mut">No messages yet. Write here to tell the people on this trip something, for example where to wait.</p>';
  const form = r.canWrite ? `<form id="mf"><label for="mt">Write a message</label><textarea id="mt" rows="3" maxlength="1000" aria-describedby="mt-hint${err ? ' mt-err' : ''}"></textarea>
    <p id="mt-hint" class="mut">Seen only by the people on this trip. Others are told there is a message, not what it says.</p>${err ? `<div class="err" id="mt-err" role="alert">${esc(err)}</div>` : ''}
    <p><button type="submit" class="primary" id="ms">Send message</button></p></form>` : '<p class="mut">This trip is closed and its details removed, so no new messages can be added.</p>';
  return `<div class="card" id="thread"><h2>Messages</h2>${list}${form}</div>`;
}
function bindThread(id, msg) {
  const f = $('#mf'); if (!f) return;
  f.onsubmit = async (ev) => {
    ev.preventDefault(); const btn = $('#ms'); if (btn.disabled) return;
    btn.disabled = true; btn.textContent = 'Sending…';
    const res = await api(`/api/rides/${id}/messages`, 'POST', { text: $('#mt').value });
    if (!res.ok) { btn.disabled = false; btn.textContent = 'Send message'; const r = await api('/api/rides/' + id); $('#thread').outerHTML = threadCard(r, res.errors?.text ?? res.error ?? 'The message was not sent. Try again.'); bindThread(id, msg); return; }
    const told = res.told ?? [];
    tripPage(id, res.duplicate ? 'That message was already sent.' : told.length ? `Message sent. ${res.notified ? 'Told' : 'They will see it when they open the trip'}: ${told.join(', ')}.` : 'Message sent.');
  };
}
async function guidePage() {
  const r = await api('/api/guide'); const files = r.files ?? [];
  $('#app').innerHTML = `<p><button type="button" id="b">Back to trips</button></p><h1 class="page-h">User guide</h1><p class="mut">Step-by-step guides for every role, with pictures. The people and trips in the pictures are sample information.</p>
  <div class="card">${files.length ? `<ul class="plain">${files.map((f) => `<li><a href="/api/guide/${esc(f.name)}" download>${esc(f.name.replace(/\.[a-z]+$/i, '').replace(/[_-]+/g, ' '))}</a> <span class="mut">(${esc(f.kind)}, ${f.kb} KB)</span></li>`).join('')}</ul>` : '<p>The guide has not been published with this copy of the app yet. Ask the controller.</p>'}</div>`;
  $('#b').onclick = () => render();
}
async function reportsPage(from = '', to = '') {
  const qs = new URLSearchParams(); if (from) qs.set('from', from); if (to) qs.set('to', to);
  const r = await api('/api/reports/summary?' + qs); const s = r.summary; const ctl = me.user_type === 'admin'; const ob = ctl ? await api('/api/outbox') : null;
  const rows = (o) => Object.entries(o).filter(([, n]) => n).map(([k, n]) => `<tr><th scope="row">${esc(LABELS_S[k] ?? k)}</th><td>${n}</td></tr>`).join('') || '<tr><td colspan="2">None in this period.</td></tr>';
  $('#app').innerHTML = `<p><button type="button" id="b">Back to trips</button></p><h1 class="page-h">Reports</h1>
  ${r.ok ? '' : `<p class="err" role="alert">${esc(r.error ?? 'Check the dates.')}</p>`}
  <form id="rf" class="card"><label for="rfrom">From</label><input id="rfrom" type="date" value="${esc(from)}"><label for="rto">To</label><input id="rto" type="date" value="${esc(to)}">
  <p class="row"><button type="submit" class="primary">Show report</button>${ctl ? `<a class="btn" id="csv" href="/api/reports/trips.csv?${qs}" download>Download trips (CSV)</a>` : ''}</p></form>
  ${s ? `<div class="card"><h2>${plural(s.total, 'trip')}</h2><table><caption class="mut">By status</caption><tbody>${rows(s.by_status)}</tbody></table>
  <table><caption class="mut">By vehicle type</caption><tbody>${rows(s.by_vehicle)}</tbody></table>
  ${bars('By site (pickup)', s.by_site.map((x) => [x.name, x.n]))}
  ${bars('By driver (all trips, completed in brackets)', s.by_driver.map((x) => [x.name, x.trips, x.completed]))}
  <p>Completed: ${plural(s.completed_passengers, 'passenger')}, ${s.completed_km_straight_line} km (straight line).</p>
  <p>Average time to approve: ${s.avg_minutes_to_approve == null ? 'no approved trips yet' : plural(s.avg_minutes_to_approve, 'minute')}.</p></div>` : ''}
  ${ctl ? `<div class="card"><h2>Messages sent</h2>${ob.enabled ? `<p class="mut">${esc(ob.line)}. While messages are redirected, a message goes only to the practice inbox, never to the real person.</p>${ob.entries.length ? `<table><caption class="mut">Latest messages</caption><thead><tr><th scope="col">When</th><th scope="col">Channel</th><th scope="col">What happened</th></tr></thead><tbody>${ob.entries.slice(0, 10).map((e) => `<tr><td>${when(e.at)}</td><td>${esc(e.channel)}</td><td>${esc(e.action === 'block' ? 'Not sent: ' + e.reason : e.recorded ? 'Not sent: no email or SMS service is connected yet' : e.redirected ? 'Sent to the practice inbox only' : 'Sent')}</td></tr>`).join('')}</tbody></table>` : '<p>No messages yet.</p>'}` : '<p>Email and SMS messages are switched off for this site.</p>'}</div>` : '<p class="mut">You can view these figures. The trip download and message log are for the controller.</p>'}`;
  $('#b').onclick = () => render();
  $('#rf').onsubmit = (ev) => { ev.preventDefault(); reportsPage($('#rfrom').value ? $('#rfrom').value + 'T00:00:00+02:00' : '', $('#rto').value ? $('#rto').value + 'T23:59:59+02:00' : ''); };
}
/** Bar list (library ui/kpi-dashboard-cards BarList pattern, plain DOM): each row is label, bar and the number in words. rows: [name, count, completed?] */
function bars(title, rows) {
  const max = Math.max(1, ...rows.map((x) => x[1]));
  return `<section class="barlist"><h3>${esc(title)}</h3>${rows.length ? `<ul class="plain">${rows.map(([n, c, d]) => `<li><div class="row" style="justify-content:space-between"><span>${esc(n)}</span><strong>${c}${d == null ? '' : ' (' + d + ')'}</strong></div><div class="bar" role="img" aria-label="${esc(n)}: ${plural(c, 'trip')}"><span style="width:${Math.round((c / max) * 100)}%"></span></div></li>`).join('')}</ul>` : '<p class="mut">None in this period.</p>'}</section>`;
}
const LABELS_S = { pending: 'Waiting for approval', approved: 'Approved, needs a driver', rejected: 'Rejected', assigned: 'Driver assigned', in_progress: 'On the way', completed: 'Completed', cancelled: 'Cancelled' };
async function placesPage(msg = '', errors = {}) {
  const pl = (await api('/api/places?all=1')).places ?? [];
  const e = (k) => errors[k] ? `<div class="err">${esc(errors[k])}</div>` : '';
  $('#app').innerHTML = `<p><button type="button" id="b">Back to trips</button></p><h1 class="page-h">Places</h1><p class="mut">Places people can pick for pickup and destination.</p>
  ${msg ? `<p class="ok" role="status">${esc(msg)}</p>` : ''}
  <form id="pf" class="card"><h2>Add a place</h2><label for="pn">Name</label><input id="pn" required>${e('name')}
  <label for="pla">Latitude</label><input id="pla" inputmode="decimal" required>${e('lat')}<label for="plo">Longitude</label><input id="plo" inputmode="decimal" required>${e('lng')}
  <p><button type="submit" class="primary">Add place</button></p></form>
  ${pl.length ? pl.map((p) => `<div class="card"><strong>${esc(p.name)}</strong> ${p.active ? '' : '<span class="chip cancelled">Hidden</span>'}<div class="mut">${p.lat}, ${p.lng}</div><p><button type="button" data-p="${esc(p.key)}" data-on="${p.active ? 0 : 1}">${p.active ? 'Hide this place' : 'Show this place'}</button></p></div>`).join('') : '<div class="card"><p>No places yet. Add the first one above.</p></div>'}`;
  $('#b').onclick = () => render();
  $('#pf').onsubmit = async (ev) => { ev.preventDefault(); const r = await api('/api/places', 'POST', { name: $('#pn').value, lat: $('#pla').value, lng: $('#plo').value }); placesPage(r.ok ? 'Place added.' : '', r.errors ?? {}); };
  document.querySelectorAll('[data-p]').forEach((b) => b.onclick = async () => { const p = pl.find((x) => x.key === b.dataset.p); const r = await api('/api/places/' + p.key, 'POST', { name: p.name, lat: p.lat, lng: p.lng, active: b.dataset.on === '1' }); placesPage(r.ok ? 'Saved.' : r.error ?? ''); });
}
boot();
