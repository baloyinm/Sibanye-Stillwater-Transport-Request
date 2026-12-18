// Role walk data (18 Dec, ui/guide-steps-test-runner 1.5.0 role map, hooks as plain data, flip-only roles). No browser here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { buildRoleMap, buildWalks, blockedLines } from '../scripts/role-walk.mjs';

test('the committed role map matches the guide scenarios; every role has a demo card; hook targets are real labels', () => {
  const map = buildRoleMap();
  assert.equal(readFileSync('tests/e2e/walk/role-map.json', 'utf8'), JSON.stringify(map, null, 1) + '\n', 'run node scripts/role-walk.mjs');
  assert.deepEqual(Object.keys(map.roles), ['G-01', 'G-02', 'G-03', 'G-04', 'G-05', 'G-06']);
  for (const r of map.roleOrder) assert.ok(map.cards[r], `card for ${r}`);
  const app = readFileSync('public/app.js', 'utf8');
  for (const a of Object.values(map.hooks.act)) { assert.ok(app.includes(`>${a.target}`) || app.includes(`'${a.target}'`), `label "${a.target}" is on a screen`); if (a.reasonLabel) assert.ok(app.includes(`>${a.reasonLabel}<`)); }
  assert.equal(map.hooks.roleFlip['G-01/3'], 'controller'); assert.equal(map.hooks.roleFlip['G-06/3'], 'controller');
});
const built = existsSync('docs/guides/pack/out/guide-tasks.json') ? false : 'pack task file not built here (npm run guide:build -- --no-render)';
test('the walk files are made with no blocked line; the driver takes over steps without a task of its own; committed files are current', { skip: built }, () => {
  const { walk, two } = buildWalks();
  assert.deepEqual(blockedLines(walk, two), []);
  assert.equal(readFileSync('tests/e2e/walk/role-walk.json', 'utf8'), JSON.stringify(walk, null, 1) + '\n', 'run node scripts/role-walk.mjs');
  assert.equal(readFileSync('tests/e2e/walk/role-walk-two.json', 'utf8'), JSON.stringify(two, null, 1) + '\n', 'run node scripts/role-walk.mjs');
  const driver = walk.roles.find((r) => r.role === 'driver');
  assert.ok(driver && driver.tasks.length === 0, 'driver is in the walk with no task of its own');
  assert.equal(walk.hooks.roleFlip['G-01/5'], 'driver');
});
test('walk-check accepts both committed walk files', () => {
  for (const f of ['role-walk.json', 'role-walk-two.json']) {
    const r = spawnSync(process.execPath, ['lib/ui/guide-steps-test-runner/walk-check.mjs', `tests/e2e/walk/${f}`], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!/PROBLEM/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  }
});
