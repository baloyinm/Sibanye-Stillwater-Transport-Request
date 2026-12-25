// Writes public/manifest.webmanifest and public/sw.js. Run after any change to a file in public/ (npm run build).
// Only these static files are saved for offline. API answers are never saved (the worker only keeps files listed here).
import { writeFileSync } from 'node:fs';
import { makeServiceWorker } from './make-sw.mjs';
import { makeManifest } from './make-manifest.mjs';
export const FILES = ['index.html', 'app.js', 'app.css', 'sign-in-shell.css', 'sign-in-shell.mjs', 'sign-in-settings.mjs', 'info-page.css', 'info-page.mjs', 'help.html', 'privacy.html', 'pwa.js', 'pwa-config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'icon-180.png'];
const m = makeManifest({ name: 'TripDesk', shortName: 'TripDesk', themeColor: '#0b5cad', backgroundColor: '#f6f7f9', description: 'Request, approve, dispatch and track trips.',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] });
writeFileSync('public/manifest.webmanifest', typeof m === 'string' ? m : JSON.stringify(m, null, 2));
const sw = makeServiceWorker({ root: 'public', files: FILES, prefix: 'transport-hub', shell: 'index.html' });
writeFileSync('public/sw.js', typeof sw === 'string' ? sw : sw.src);
// Library ui/demo-quick-login-panel 1.8.0: on the demo deployment the made-up demo people are a static file, so the sign-in page can draw them at once.
// Written only when the host switch is on at build time (hosted demo = supabase store); absent file = the page asks the server as before.
import { existsSync, rmSync } from 'node:fs';
const demoOn = /^(1|true|yes|on)$/i.test(process.env.DEMO_LOGIN_ENABLED ?? '') && (process.env.DATA_MODE ?? '') === 'supabase';
if (demoOn) { const { DEMO_ACCOUNTS } = await import('../src/supabase-store.mjs'); writeFileSync('public/demo-people.json', JSON.stringify(DEMO_ACCOUNTS.map(({ email, role, name }) => ({ email, role, name })))); console.log('public/demo-people.json written (' + DEMO_ACCOUNTS.length + ' sample accounts).'); }
else if (existsSync('public/demo-people.json')) rmSync('public/demo-people.json');
console.log('PWA files written.');
