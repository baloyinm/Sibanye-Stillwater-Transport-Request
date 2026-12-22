// docs/golive/GAPS.txt is what tools/go_live_gaps.sh prints today (library data/supabase-install-check-sql 1.1.0, names only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const LIB = process.env.LIBRARY ?? '';
test('the gap sheet is current', { skip: !(LIB && existsSync(`${LIB}/data/supabase-install-check-sql/render_check.py`)) && 'set LIBRARY' }, () => {
  const r = spawnSync('tools/go_live_gaps.sh', { encoding: 'utf8', env: { ...process.env, LIBRARY: LIB } });
  assert.equal(r.stdout, readFileSync('docs/golive/GAPS.txt', 'utf8'), 're-run tools/go_live_gaps.sh --write');
});
test('the gap sheet names 002 to 004 and holds no values', () => {
  const t = readFileSync('docs/golive/GAPS.txt', 'utf8');
  for (const f of ['002_demo_reset.sql', '003_trip_messages.sql', '004_one_busy_trip_per_driver.sql']) assert.match(t, new RegExp(f));
  assert.doesNotMatch(t, /=|postgres(ql)?:\/\//);
});
