#!/usr/bin/env node
// Messaging smoke for TripDesk: one test message per channel (email, SMS), always through the delivery mode.
// Uses integrations/email-sms-messaging 1.11.0 smoke (lib/integrations/email-sms-messaging/js/smoke.js) with the providers chosen in
// EMAIL_PROVIDER / SMS_PROVIDER (src/providers.mjs). Safe by default:
//   node scripts/comms-smoke.mjs                 plan only: says what would happen per channel, sends nothing
//   node scripts/comms-smoke.mjs --send          sends one test message per channel (redirect mode: test inbox / number only)
//   --allow-live --to-email <yours> --to-sms <yours>   needed before a channel in live mode is tried (production only)
// The report never prints an address, a number, a key or the message body. Exit 1 on PROBLEM.
import { runSmoke, smokePlan, smokeText } from '../lib/integrations/email-sms-messaging/js/smoke.js';
import { MemoryOutbox } from '../lib/integrations/email-sms-messaging/js/delivery-mode.js';
import { chosenProvider, providerFor, PROVIDER_SETTINGS } from '../src/providers.mjs';

export function smokeSenders(env) {
  const senders = {};
  for (const ch of ['email', 'sms']) {
    const name = chosenProvider(ch, env);
    const s = providerFor(ch, env);
    // The recorder answers "sent" without sending; the smoke must call that "no provider", not a pass.
    senders[ch] = s.name.endsWith('-recorder') ? { name: 'not-configured', send: s.send } : s;
    senders[ch].chosen = name;
  }
  return senders;
}

export async function main(argv = process.argv.slice(2), env = process.env, log = console.log) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const send = argv.includes('--send');
  const opts = { env, senders: smokeSenders(env), channels: ['email', 'sms'], label: 'TripDesk', allowLive: argv.includes('--allow-live'), to: { email: arg('--to-email'), sms: arg('--to-sms') }, outbox: new MemoryOutbox().log };
  for (const ch of ['email', 'sms']) {
    const chosen = opts.senders[ch].chosen;
    log(`${ch}: provider ${chosen}${PROVIDER_SETTINGS[ch][chosen]?.length ? ` (reads ${PROVIDER_SETTINGS[ch][chosen].join(', ')})` : ''}`);
  }
  if (!send) { const lines = smokePlan(opts); log(smokeText(lines, true, true)); return 0; }
  const report = await runSmoke(opts);
  log(report.text);
  return report.ok ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main().then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(1); });
