// Private-word check for a public repository: fails when a file repeats a word or two-word phrase that must not be published
// (a client's name, a person's name, an old host). The list holds only SHA-256 hashes, so the check itself never publishes
// the words it guards. Text files are read directly; PDFs are read with pdftotext when it is installed (NOT RUN otherwise).
//
// Pattern: automations/public-private-split-check-script (leakedStrings) and ui/brand-leak-scan-script (stale exemptions),
// changed to take hashes instead of plain strings.
//
// Hash file (JSON): { "hashes": { "<sha256 of the lower-case words joined by one space>": "label, no name" },
//                     "known": { "<path>": "why it still holds a word, and until when" } }
// A "known" file that no longer holds any word fails too, so an old exemption cannot hide a new leak.
// CLI: node scripts/private-words-check.mjs tests/fixtures/private-word-hashes.json  (exit 1 on any problem)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SKIP_DIRS = new Set(['.git', 'node_modules', '.vercel', 'dist', '.next', 'coverage']);
export const hashWords = (words) => createHash('sha256').update(words.toLowerCase().trim().split(/\s+/).join(' ')).digest('hex');
/** Words of a text: lower case, letters and digits only. */
export const tokens = (text) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Labels of the hashed words or two-word phrases found in this text (each label once). */
export function findHashed(text, hashes) {
  const t = tokens(text); const found = new Set();
  for (let i = 0; i < t.length; i++) {
    const one = hashWords(t[i]); if (hashes[one]) found.add(hashes[one]);
    if (i + 1 < t.length) { const two = hashWords(`${t[i]} ${t[i + 1]}`); if (hashes[two]) found.add(hashes[two]); }
  }
  return [...found];
}

function* walk(dir, root) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name); const st = statSync(p);
    if (st.isDirectory()) yield* walk(p, root); else if (st.isFile()) yield relative(root, p).split('\\').join('/');
  }
}
const isBinary = (buf) => buf.subarray(0, 8000).includes(0);
let pdftotext;
const pdfText = (file) => {
  if (pdftotext === undefined) { try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); pdftotext = true; } catch { pdftotext = false; } }
  if (!pdftotext) return null;
  try { return execFileSync('pdftotext', [file, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); } catch { return null; }
};

/** Scan a folder. Returns { problems: [string], notRun: [string], scanned: number }. */
export function scan(root, { hashes, known = {} }) {
  const problems = []; const notRun = []; const hit = new Set(); let scanned = 0;
  for (const rel of walk(root, root)) {
    const full = join(root, rel); let text = null;
    if (rel.toLowerCase().endsWith('.pdf')) { text = pdfText(full); if (text == null) { notRun.push(`${rel}: PDF not read (pdftotext not installed)`); continue; } }
    else { const buf = readFileSync(full); if (isBinary(buf)) continue; text = buf.toString('utf8'); }
    scanned++;
    const labels = findHashed(text, hashes);
    if (!labels.length) continue;
    hit.add(rel);
    if (!known[rel]) problems.push(`${rel}: holds a private word (${labels.join(', ')})`);
  }
  for (const rel of Object.keys(known)) {
    if (!hit.has(rel) && !notRun.some((n) => n.startsWith(`${rel}:`))) problems.push(`${rel}: listed as known but no longer holds a private word; remove it from "known"`);
  }
  return { problems, notRun, scanned };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cfgPath = resolve(process.argv[2] ?? 'tests/fixtures/private-word-hashes.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const root = resolve(dirname(cfgPath), cfg.root ?? '../..');
  const r = scan(root, cfg);
  for (const n of r.notRun) console.log(`NOT RUN ${n}`);
  for (const p of r.problems) console.log(`PROBLEM ${p}`);
  console.log(`private-words: ${r.scanned} files read, ${r.problems.length} problems`);
  process.exit(r.problems.length ? 1 : 0);
}
