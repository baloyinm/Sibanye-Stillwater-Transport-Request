// T_VENDOR_05 (pattern from dnr-assist api/tests/test_vendored_library.py): lib/HAND-COPIES.txt lists library files
// copied by hand; each must still hash as recorded, so nobody edits a library copy in this repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

test('T_VENDOR_05 hand-copied library files are unchanged', () => {
  const rows = readFileSync(join(REPO, 'lib/HAND-COPIES.txt'), 'utf8').split('\n')
    .filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('|').map((c) => c.trim()));
  assert.ok(rows.length >= 1);
  for (const [sha, path, version] of rows) {
    assert.match(version, /^\S+\/\S+ \d+\.\d+\.\d+ @ [0-9a-f]{7,}$/, version);
    const got = createHash('sha256').update(readFileSync(join(REPO, path))).digest('hex');
    assert.equal(got, sha, `${path} was edited; copy the library file again (${version})`);
  }
});
