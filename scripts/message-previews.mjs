// The guide's message pictures: the four notices a person gets most, built by src/messaging.mjs buildMessage exactly as they are
// sent (same template, same checks), drawn as a plain page (the email as it arrives, then the SMS) and photographed with the
// system Chromium in headless mode (no package). Nothing is sent. Sample people and places only.
//   node scripts/message-previews.mjs [--out docs/guides/pack/screens] [--chromium /usr/bin/chromium]
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildMessage } from '../src/messaging.mjs';
import { loadOrg } from '../src/org.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const out = resolve(arg('--out', 'docs/guides/pack/screens')), chromium = arg('--chromium', '/usr/bin/chromium');
const env = { COMMS_MODE: 'redirect', TZ_NAME: 'Africa/Johannesburg' };
const now = () => new Date('2026-12-29T07:30:00Z');
// the logo travels as a picture inside the page here, so the photograph shows it without reaching a web address
const icon = `data:image/png;base64,${readFileSync(new URL('../public/icon-192.png', import.meta.url)).toString('base64')}`;
const base = loadOrg({});
const org = { ...base, logo: { ...base.logo, primary: icon }, messaging: { ...base.messaging, logoUrl: icon } };
const who = { name: 'Thabo Mokoena', email: 'thabo.mokoena@example.invalid', phone: '+27 82 000 0001' };
const trip = 'Main depot to Shaft 4 office';
export const MESSAGES = [
  ['message-1-request-sent', 'Your trip request was sent. You will be told when it is decided.'],
  ['message-2-approved', `Your trip from ${trip} was approved.`],
  ['message-3-driver', `Your trip from ${trip} has a driver.`],
  ['message-4-new-message', `New message from Lerato Dlamini on the trip from ${trip}. Open the trip to read it.`],
];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'tripdesk-messages-'));
for (const [name, text] of MESSAGES) {
  const { bundle } = buildMessage({ org, env, appUrl: 'https://transport.example.invalid', now }, who, { title: 'Transport trip update', text, reference: 'TRH-TRIP-2026-000101' });
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(bundle.email.subject)}</title><style>body{margin:0;background:#eef1f4;font:15px/1.5 Arial,sans-serif;color:#1b2430}.wrap{max-width:720px;margin:0 auto;padding:20px}.lbl{font-weight:700;margin:14px 0 6px}.mail{background:#fff;border:1px solid #d5dae0;border-radius:8px;overflow:hidden}.sms{background:#e7f5e8;border-radius:14px;padding:12px 16px;max-width:420px;white-space:pre-wrap}</style></head><body><div class="wrap">
<p class="lbl">Email · Subject: ${esc(bundle.email.subject)}</p><div class="mail">${bundle.email.html.replace(/^[\s\S]*?<body[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '')}</div>
<p class="lbl">Text message (SMS)</p><div class="sms">${esc(bundle.sms.text)}</div></div></body></html>`;
  const file = join(tmp, `${name}.html`);
  writeFileSync(file, page);
  execFileSync(chromium, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--screenshot=${join(out, `${name}.png`)}`, '--window-size=760,1150', `file://${file}`], { stdio: 'ignore' });
  console.log(`${name}.png`);
}
