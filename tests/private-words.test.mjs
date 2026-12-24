// The repository is public: no file may repeat a client's name, a person's name or the old host (hashed list, so this test
// never publishes the words itself). See scripts/private-words-check.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { scan, findHashed, hashWords } from '../scripts/private-words-check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const cfg = JSON.parse(readFileSync(new URL('./fixtures/private-word-hashes.json', import.meta.url), 'utf8'));

test('no file in the repository holds a private word (client, person, old host)', (t) => {
  const r = scan(root, cfg);
  if (r.notRun.length) t.diagnostic(`NOT RUN: ${r.notRun.length} PDF(s), pdftotext not installed`);
  assert.deepEqual(r.problems, []);
  assert.ok(r.scanned > 50, 'the scan read the repository');
});

test('the check catches a planted word, a two-word phrase across punctuation, and a stale exemption', () => {
  const hashes = { [hashWords('zebra')]: 'made-up word', [hashWords('blue harbour')]: 'made-up phrase' };
  assert.deepEqual(findHashed('Built for ZEBRA-mining', hashes), ['made-up word']);
  assert.deepEqual(findHashed('the Blue, Harbour depot', hashes), ['made-up phrase']);
  assert.deepEqual(findHashed('zebras and blue harbours', hashes), [], 'whole words only');
  const dir = mkdtempSync(join(tmpdir(), 'pw-'));
  mkdirSync(join(dir, 'docs')); writeFileSync(join(dir, 'docs', 'a.md'), 'Trips for Zebra staff'); writeFileSync(join(dir, 'clean.md'), 'nothing here');
  writeFileSync(join(dir, 'bin.dat'), Buffer.from([0, 1, 2, 0x7a, 0x65, 0x62, 0x72, 0x61]));
  const r = scan(dir, { hashes, known: { 'clean.md': 'old reason' } });
  assert.equal(r.problems.length, 2);
  assert.match(r.problems.join('\n'), /docs\/a\.md: holds a private word \(made-up word\)/);
  assert.match(r.problems.join('\n'), /clean\.md: listed as known but no longer holds/);
  assert.equal(r.problems.some((p) => p.includes('bin.dat')), false, 'binary files are skipped');
});

test('the hash list itself names nobody', () => {
  const text = JSON.stringify(cfg.hashes);
  assert.ok(Object.keys(cfg.hashes).every((h) => /^[0-9a-f]{64}$/.test(h)));
  assert.deepEqual(findHashed(text, cfg.hashes), []);
});
