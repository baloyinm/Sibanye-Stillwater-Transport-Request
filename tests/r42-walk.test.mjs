// Round 42: walk R4 items 37 and 38 (headings and the time zone on every time). Static checks, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('R4-37: no stray h1 in the page; each view title is an h1', () => {
  assert.equal((index.match(/<h1\b/g) || []).length, 0, 'the sign-in shell brings its own h1');
  for (const t of ['${title}', 'Request a trip', 'User guide', 'Reports', 'Places']) assert.ok(app.includes(`<h1 class="page-h">${t}</h1>`), t);
  assert.ok(/<h1 class="page-h">\$\{esc\(x\.pickup_address\)\} to/.test(app), 'trip page');
});
test('R4-38: times say SAST', () => {
  assert.ok(/WHEN\.format\(d\)\.replace\(' at ', ', '\) \+ ' SAST'/.test(app));
  assert.ok(/timeZone: 'Africa\/Johannesburg'/.test(app));
});
