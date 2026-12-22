// Client handover pack (18 Dec): the acceptance script is made from the guide scenarios and the client edition passes the
// client word check (rules/user-guide-template 2.4.0 client edition; the script by rules/acceptance-test-script-template 1.2.0 generate.mjs, settings in docs/acceptance-settings.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { buildScript, readPack, settingsProblems } from '../lib/rules/acceptance-test-script-template/generate.mjs';
const SETTINGS = JSON.parse(readFileSync('docs/acceptance-settings.json', 'utf8'));
const SAFETY = SETTINGS.safety.map((r) => [r.do, r.expect, r.test]);

test('the acceptance test script is up to date with the guide scenarios and covers every scenario and safety check', () => {
  assert.deepEqual(settingsProblems(SETTINGS), []);
  const text = buildScript(readPack('docs/guides/pack'), SETTINGS);
  assert.equal(readFileSync('docs/ACCEPTANCE-TEST-SCRIPT.md', 'utf8'), text, 'run npm run acceptance:script');
  for (const id of ['S-01', 'S-02', 'S-03', 'S-04', 'S-05', 'S-06']) assert.match(text, new RegExp(`## ${id} `));
  assert.equal((text.match(/^\| S\d+ \|/gm) ?? []).length, SAFETY.length);
  for (const [, , t] of SAFETY) for (const f of t.split(', ')) assert.ok(existsSync(f), `${f} named as proof exists`);
  assert.match(text, /\*\*Sign-off\.\*\*/);
});
test('the client edition stays DRAFT until the owner issues it, and lists only client-worded known limits', () => {
  const c = JSON.parse(readFileSync('docs/guides/pack/pack-client.json', 'utf8'));
  assert.equal(c.edition, 'client'); assert.equal(c.status, 'DRAFT'); assert.equal(c.audience, 'client');
  assert.ok(!c.documents.some((d) => ['04-build-brief', '05-user-test-guide', '03-functional-spec'].includes(d.id)), 'internal documents stay out');
  const k = JSON.parse(readFileSync('docs/guides/pack/known-issues.json', 'utf8'));
  for (const i of k.filter((x) => x.client)) assert.doesNotMatch(JSON.stringify(i.client), /provider|database|script|demo|NOTIFY|npm/i);
});
const lib = process.env.LIBRARY;
test('the client edition passes the client word check', { skip: lib && existsSync(`${lib}/rules/user-guide-template/pack/build_pack.py`) ? false : 'set LIBRARY to the Re-usable-Component clone' }, () => {
  const r = spawnSync('python3', ['scripts/client-pack-check.py'], { encoding: 'utf8', env: process.env });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /0 PROBLEM/);
});
