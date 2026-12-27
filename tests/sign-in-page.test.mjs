// Round 37: the sign-in page standard (library ui/white-label-ui-kit 1.30.0 sign-in shell) and the help and privacy pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signInShellProblems, renderSignInShell } from '../public/sign-in-shell.mjs';
import { SHELL } from '../public/sign-in-settings.mjs';
const FILES = readFileSync(new URL('../scripts/build-pwa.mjs', import.meta.url), 'utf8').match(/export const FILES = \[([^\]]*)\]/)[1];

test('the sign-in page meets the standard: header, card, sample panel, welcome panel, footer', () => {
  assert.deepEqual(signInShellProblems(SHELL), []);
  const html = renderSignInShell({ ...SHELL, formHtml: '<form></form>', sample: { html: '' } });
  for (const part of ['si-header', 'si-welcome', 'si-sample', 'si-footer', 'Explore with a sample account', 'Everything here is sample information.', 'Version 1.0.0']) assert.ok(html.includes(part), part);
  assert.equal((html.match(/<h1/g) || []).length, 1);
});
test('help and privacy pages carry the same footer, use client words and are saved for offline', () => {
  for (const f of ['help.html', 'privacy.html']) {
    const t = readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
    assert.match(t, /class="si-footer"/); assert.match(t, /All rights reserved/);
    assert.doesNotMatch(t, /\bdemo\b|made up|invented|fake/i);
    assert.ok(FILES.includes(f), f);
  }
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(index, /DEMO DATA|made up/i);
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /passenger\(s\)|trip\(s\)|minute\(s\)|Made-up|Demo sign-in/);
});

// Round 40 TD2: after sign-in the page has the kit header (current logo and name, Help, who is signed in, Sign out) and footer.
test('signed in: the kit header with the logo and name, and the kit footer', async () => {
  const { renderSiteHeader, renderSiteFooter } = await import('../public/sign-in-shell.mjs');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(app, /\$\('#top'\)\.innerHTML = renderSiteHeader\(\{ appName: SHELL\.appName, logoSrc: SHELL\.logoSrc/);
  assert.match(app, /renderSiteFooter\(\{ appName: SHELL\.appName, footer: SHELL\.footer \}\)/);
  assert.match(index, /<div id="top" class="si-chrome td-chrome" hidden><\/div>/);
  assert.doesNotMatch(index, /<header id="top"><h1>TripDesk<\/h1>/);
  const head = renderSiteHeader({ appName: SHELL.appName, logoSrc: SHELL.logoSrc, homeHref: '/', headerLinks: SHELL.headerLinks, actionsHtml: '<span id="who">Thabo · Requester</span>' });
  assert.match(head, /<img class="si-logo" src="\/icon-192\.png"/);
  assert.match(head, /<span class="si-name">TripDesk<\/span>/);
  assert.match(head, /href="\/help\.html">Help/);
  const foot = renderSiteFooter({ appName: SHELL.appName, footer: SHELL.footer });
  for (const part of ['All rights reserved', 'href="/privacy.html"', 'Version 1.0.0']) assert.ok(foot.includes(part), part);
});
