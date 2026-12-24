// docs/POPIA-PACK.md must name every table the database files create, so a new table cannot hold personal information
// without saying why (the check of library data/popia-ropa-and-data-dictionary-generator: "unclassified" must be empty).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = (d) => readdirSync(new URL(`../database/${d}`, import.meta.url)).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(new URL(`../database/${d}${f}`, import.meta.url), 'utf8'));
const tablesIn = (sqls) => [...new Set(sqls.flatMap((s) => [...s.matchAll(/create table if not exists\s+(?:public\.)?(\w+)/gi)].map((m) => m[1].toLowerCase())))].sort();
const pack = readFileSync(new URL('../docs/POPIA-PACK.md', import.meta.url), 'utf8');
const rows = pack.split('\n').filter((l) => /^\| [a-z_]+/.test(l)).map((l) => l.split('|')[1]);

test('every MariaDB and Supabase table is in the POPIA pack table list', () => {
  const all = [...tablesIn(dir('')), ...tablesIn(dir('supabase/'))];
  assert.ok(all.length >= 18, 'the database files were read');
  const missing = all.filter((t) => !rows.some((r) => new RegExp(`(^|[\\s(])${t}([\\s)]|$)`).test(r)));
  assert.deepEqual(missing, []);
});
