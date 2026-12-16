// Email and SMS provider slot (NOTIFY=messages). OFF by default: the only provider wired in is "none", which records the
// message and sends nothing. Which real provider to use is the owner's choice (PLAN.md Q5), so none is wired in this copy
// and no provider key is in this repo. Every provider still sits inside the delivery mode (src/messaging.mjs: COMMS_MODE
// off | redirect | allowlist | live), so a provider alone never reaches a real person.
//
// Pattern: the provider registry of integrations/email-sms-messaging (src/providers.ts), ported to plain JavaScript.
// To wire one in after the owner has chosen: register it here with a maker that reads its key from the environment
// (never from this file), returns null when that key is missing, and returns { name, async send(m) } where send never throws
// and answers { status: 'sent' | 'failed' | 'not_configured', providerId?, error? }. Then follow docs/MESSAGING.md.

export const RECORDED = 'recorded-not-sent';
const recorder = (channel) => ({ name: `${channel}-recorder`, async send() { return { status: 'sent', providerId: RECORDED }; } });

const makers = { email: new Map([['none', () => recorder('email')]]), sms: new Map([['none', () => recorder('sms')]]) };
const KEY = { email: 'EMAIL_PROVIDER', sms: 'SMS_PROVIDER' };

/** Add a provider for 'email' or 'sms'. make(env) returns the sender, or null when its settings are missing. */
export function registerProvider(channel, name, make) {
  if (!makers[channel]) throw new Error(`Unknown channel ${channel}.`);
  makers[channel].set(String(name).toLowerCase(), make);
}
export const providerNames = (channel) => [...makers[channel].keys()];

/** The provider name chosen in the environment (EMAIL_PROVIDER / SMS_PROVIDER), checked at start-up. Default: none. */
export function chosenProvider(channel, env = process.env) {
  const name = String(env[KEY[channel]] ?? 'none').trim().toLowerCase() || 'none';
  if (!makers[channel].has(name)) {
    throw new Error(`${KEY[channel]}=${name} is not wired into this copy of TripDesk (wired: ${providerNames(channel).join(', ')}). Which provider to use is the owner's choice; see docs/MESSAGING.md.`);
  }
  return name;
}

/** The sender for a channel. A provider whose settings are missing falls back to the recorder, so nothing is sent by accident. */
export function providerFor(channel, env = process.env) {
  const name = chosenProvider(channel, env);
  let sender = null;
  try { sender = makers[channel].get(name)(env); } catch { sender = null; }
  if (!sender) { console.warn(`${KEY[channel]}=${name}: its settings are missing, so messages are only recorded.`); return recorder(channel); }
  return sender;
}
