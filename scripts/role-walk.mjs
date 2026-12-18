#!/usr/bin/env node
// Builds the role walk for ui/guide-steps-test-runner 1.5.0 (copied unchanged to lib/ui/guide-steps-test-runner) from the
// documentation pack, with no browser:
//   docs/guides/pack/scenarios  ->  tests/e2e/walk/role-map.json  (task -> role, demo cards, hooks as plain data)
//   walk-check --from-map        ->  tests/e2e/walk/role-walk.json (default server) and role-walk-two.json (two-step server)
// then checks both walks and their shot plans. The browser run itself is the owner's booked browser step:
//   npx playwright test tests/e2e/role-walk.spec.ts   (needs @playwright/test and Chromium; nothing is installed here)
// Usage: node scripts/role-walk.mjs [--check]   (--check: exit 1 if the committed walk files are out of date)
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACK = join(ROOT, 'docs/guides/pack');
const WALK = join(ROOT, 'tests/e2e/walk');
const CHECK = join(ROOT, 'lib/ui/guide-steps-test-runner/walk-check.mjs');
const TWO_STEP = ['G-04']; // needs APPROVAL_CHAIN=two and DRIVER_ACCEPT=accept (second server)
const LOCAL_ONLY = ['G-06']; // trip messages: work on the local server; on the hosted demo only after 003 is applied

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const json = (o) => JSON.stringify(o, null, 1) + '\n';

export function buildRoleMap() {
  const scen = readdirSync(join(PACK, 'scenarios')).filter((f) => f.endsWith('.json')).sort().map((f) => read(join(PACK, 'scenarios', f)));
  const roles = read(join(PACK, 'roles.json')).roles;
  const map = { walk: 'TripDesk role walk', roles: {}, roleOrder: roles.map((r) => r.id), cards: {}, signIn: { method: 'demo-card', route: '/' }, roleSettings: {},
    hooks: { act: {}, roleFlip: {}, flipBy: { method: 'sign-in' }, reason: 'No vehicle is free' } };
  for (const r of roles) { map.cards[r.id] = r.demoPerson; map.roleSettings[r.id] = { landsOn: '/' }; }
  scen.forEach((s, i) => {
    const id = `G-${String(i + 1).padStart(2, '0')}`;
    map.roles[id] = s.steps[0].role;
    s.steps.forEach((st, k) => { if (k > 0 && st.role !== s.steps[k - 1].role) map.hooks.roleFlip[`${id}/${st.n}`] = st.role; });
    for (const st of s.steps) {
      if (st.label === 'Reject trip') map.hooks.act[`${id}/${st.n}`] = { kind: 'click-then-reason', target: 'Reject trip', reasonLabel: 'Reason for rejecting' };
      if (st.label === 'Send message') map.hooks.act[`${id}/${st.n}`] = { kind: 'fill', target: 'Write a message', value: st.role === 'requester' ? 'Please pick me up at the main gate.' : 'Noted, the driver will wait at the main gate.' };
    }
  });
  return map;
}

function fromMap(tasks, map) {
  const dir = mkdtempSync(join(tmpdir(), 'walk-'));
  const t = join(dir, 'tasks.json'), m = join(dir, 'map.json'), o = join(dir, 'walk.json');
  writeFileSync(t, json(tasks));
  const keep = (obj) => Object.fromEntries(Object.entries(obj).filter(([k]) => tasks.some((x) => k === x.id || k.startsWith(x.id + '/'))));
  writeFileSync(m, json({ ...map, roles: keep(map.roles), hooks: { ...map.hooks, act: keep(map.hooks.act), roleFlip: keep(map.hooks.roleFlip) } }));
  const r = spawnSync(process.execPath, [CHECK, '--from-map', t, m, '--out', o], { encoding: 'utf8' });
  const problems = (r.stdout + r.stderr).split('\n').filter((l) => l.startsWith('PROBLEM'));
  // Since ui/guide-steps-test-runner 1.5.0 a roleFlip may name a role with no task of its own (the driver only acts part-way
  // through a trip), so nothing should be blocked. Any such line is still reported as BLOCKED, never hidden.
  const blocked = problems.filter((l) => / is not a role of this walk$/.test(l));
  if (problems.length > blocked.length || (r.status !== 0 && !blocked.length)) throw new Error('walk-check --from-map: ' + r.stdout + r.stderr);
  if (blocked.length) return { blocked };
  const walk = read(o);
  for (const role of walk.roles) for (const task of role.tasks) if (LOCAL_ONLY.includes(task.id)) task.inDemo = true;
  return walk;
}

export function buildWalks() {
  // The pack's own task file (rules/user-guide-template writes it to out/, which is not committed): rebuild it without rendering.
  const tasksFile = join(PACK, 'out/guide-tasks.json');
  if (!existsSync(tasksFile)) throw new Error('docs/guides/pack/out/guide-tasks.json is missing: run LIBRARY=... npm run guide:build -- --no-render first');
  const tasks = read(tasksFile);
  const map = buildRoleMap();
  return { map, walk: fromMap(tasks.filter((t) => !TWO_STEP.includes(t.id)), map), two: fromMap(tasks.filter((t) => TWO_STEP.includes(t.id)), map) };
}
export const blockedLines = (...walks) => walks.flatMap((w) => w.blocked ?? []).map((l) => l.replace(/^PROBLEM/, 'BLOCKED (library)'));

if (import.meta.url === `file://${process.argv[1]}`) {
  const { map, walk, two } = buildWalks();
  const blocked = blockedLines(walk, two);
  const files = { 'role-map.json': map, ...(blocked.length ? {} : { 'role-walk.json': walk, 'role-walk-two.json': two }) };
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([f, o]) => !existsSync(join(WALK, f)) || readFileSync(join(WALK, f), 'utf8') !== json(o)).map(([f]) => f);
    console.log(stale.length ? `role walk: OUT OF DATE ${stale.join(', ')} (run node scripts/role-walk.mjs)` : 'role walk: up to date');
    if (stale.length) process.exit(1);
  } else for (const [f, o] of Object.entries(files)) writeFileSync(join(WALK, f), json(o));
  if (blocked.length) {
    console.log(blocked.join('\n'));
    console.log('role walk: role map written; walk files NOT made (the walk checker refused a flip-only role). Browser runner meanwhile: npm run guide:walk (tests/e2e/guide-walk.py, all four roles).');
    process.exit(0);
  }
  for (const f of ['role-walk.json', 'role-walk-two.json']) {
    const r = spawnSync(process.execPath, [CHECK, '--plan', join(WALK, f)], { encoding: 'utf8', cwd: ROOT });
    process.stdout.write(r.stdout + r.stderr);
    if (r.status === 1) process.exit(1); // 3 = NOT RUN here (no Playwright or browser): expected on this machine
  }
}
