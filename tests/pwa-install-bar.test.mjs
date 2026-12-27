// Install bar and offline worker (library ui/offline-pwa-shell-template 1.10.0, round 40).
// Runs the real public/pwa.js against a small fake page (same method as the library's own pwa-client.test.mjs):
// a wide screen with a mouse gets no install bar, a phone does, and the app's own settings do not turn that off.
// Also proves public/sw.js is the one the build writes for the files the page needs today.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { makeServiceWorker } from '../scripts/make-sw.mjs';

const src = readFileSync(new URL('../public/pwa.js', import.meta.url), 'utf8');
const cfgSrc = readFileSync(new URL('../public/pwa-config.js', import.meta.url), 'utf8');

function run({ phone = true, fire = true } = {}) {
  const mm = (q) => ({ matches: /display-mode/.test(q) ? false : phone });
  const listeners = {}; const cards = [];
  const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, remove() {}, textContent: '', set id(v) { cards.push(v); }, get id() { return ''; } });
  const win = { addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); }, matchMedia: mm };
  const ctx = {
    window: win, matchMedia: mm, navigator: { userAgent: 'Mozilla/5.0 Chrome', standalone: false }, URLSearchParams,
    location: { search: '', pathname: '/', hash: '', protocol: 'https:', hostname: 'example' },
    history: { state: null, replaceState() {} }, localStorage: { getItem: () => null, setItem() {} },
    document: { readyState: 'complete', body: { appendChild() {}, style: {} }, documentElement: { style: {} }, createElement: el, getElementById: () => null, addEventListener() {}, hidden: false, querySelectorAll: () => [] },
    setTimeout: (f) => { f(); return 0; }, setInterval() {}, clearTimeout() {}, ResizeObserver: undefined, Date,
  };
  ctx.window.document = ctx.document;
  vm.createContext(ctx);
  vm.runInContext(cfgSrc.replace(/^\s*window\./m, 'window.'), ctx);
  vm.runInContext(src, ctx);
  if (fire) (listeners.beforeinstallprompt || []).forEach((f) => f({ preventDefault() {} }));
  return cards;
}

test('PWA-01 a wide screen with a mouse never gets the install bar', () => {
  assert.ok(!run({ phone: false }).includes('pwa-install'));
});
test('PWA-02 a phone still gets the install bar when the browser offers it', () => {
  assert.ok(run({ phone: true }).includes('pwa-install'));
});
test('PWA-03 the app settings keep the library default (install only on a phone)', () => {
  assert.doesNotMatch(cfgSrc, /installOn\s*:\s*['"]any['"]/);
  assert.match(src, /phoneQuery: '\(max-width: 820px\), \(pointer: coarse\)'/);
});
test('PWA-04 public/sw.js is the worker the build writes for the current files', () => {
  const { FILES } = { FILES: JSON.parse(readFileSync(new URL('../scripts/build-pwa.mjs', import.meta.url), 'utf8').match(/export const FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"')) };
  const sw = makeServiceWorker({ root: 'public', files: FILES, prefix: 'transport-hub', shell: 'index.html' });
  assert.equal(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), typeof sw === 'string' ? sw : sw.src, 'run npm run build');
});
