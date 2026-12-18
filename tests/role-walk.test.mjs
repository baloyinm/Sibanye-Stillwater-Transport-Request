// Role walk data (18 Dec, ui/guide-steps-test-runner 1.3.0 role map, hooks as plain data). No browser here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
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
test('the walk checker blocks only the flip-only roles (a library gap), nothing else', { skip: existsSync('docs/guides/pack/out/guide-tasks.json') ? false : 'pack task file not built here (npm run guide:build -- --no-render)' }, () => {
  const { walk, two } = buildWalks();
  const lines = blockedLines(walk, two);
  assert.ok(lines.every((l) => /(driver|supervisor|controller) is not a role of this walk$/.test(l)), lines.join('\n'));
});
