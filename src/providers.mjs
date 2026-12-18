// Email and SMS provider slot (NOTIFY=messages). OFF by default: the default provider is "none", which records the
// message and sends nothing. Which real provider to use is the owner's choice (PLAN.md Q5). The library providers are wired
// in ready (18 Dec: resend for email; twilio, clickatell, bulksms for SMS, from integrations/email-sms-messaging 1.11.0,
// pinned in lib/), but none is chosen and no provider key is in this repo. Every provider still sits inside the delivery mode (src/messaging.mjs: COMMS_MODE
// off | redirect | allowlist | live), so a provider alone never reaches a real person.
//
// Pattern: the provider registry of integrations/email-sms-messaging (src/providers.ts), ported to plain JavaScript.
// To wire one in after the owner has chosen: register it here with a maker that reads its key from the environment
// (never from this file), returns null when that key is missing, and returns { name, async send(m) } where send never throws
// and answers { status: 'sent' | 'failed' | 'not_configured', providerId?, error? }. Then follow docs/MESSAGING.md.

import { ResendEmailSender } from '../lib/integrations/email-sms-messaging/js/resend.js';
import { twilioFromEnv, ClickatellSmsSender, BulkSmsSender, normalizePhone } from '../lib/integrations/email-sms-messaging/js/providers.js';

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

// ---- Library providers, wired in ready (18 Dec). Each reads its key from the environment and returns null when it is
// missing, so providerFor falls back to the recorder. None is used until EMAIL_PROVIDER / SMS_PROVIDER names it.
/** SMS numbers on file are local ("082 ..."); providers want +27... SMS_COUNTRY_CODE (default 27) fills the country. */
const e164Sms = (inner, env) => ({
  name: inner.name,
  async send(m) {
    const to = normalizePhone(String(m.to ?? ''), String(env.SMS_COUNTRY_CODE ?? '27'));
    if (!to) return { status: 'failed', error: 'The phone number on file is not a full number.' };
    return inner.send({ ...m, to });
  },
});
registerProvider('email', 'resend', (env) => (env.RESEND_API_KEY && env.EMAIL_FROM ? new ResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM) : null));
registerProvider('sms', 'twilio', (env) => {
  const { sender } = twilioFromEnv({ accountSidEnvVar: 'TWILIO_ACCOUNT_SID', apiKeySidEnvVar: 'TWILIO_API_KEY_SID', apiKeySecretEnvVar: 'TWILIO_API_KEY_SECRET', authTokenEnvVar: 'TWILIO_AUTH_TOKEN', fromEnvVar: 'SMS_FROM' }, env);
  return sender ? e164Sms(sender, env) : null;
});
registerProvider('sms', 'clickatell', (env) => (env.CLICKATELL_API_KEY ? e164Sms(new ClickatellSmsSender(env.CLICKATELL_API_KEY, env.SMS_FROM || undefined), env) : null));
registerProvider('sms', 'bulksms', (env) => (env.BULKSMS_TOKEN ? e164Sms(new BulkSmsSender(env.BULKSMS_TOKEN, env.SMS_FROM || undefined), env) : null));

/** The settings each wired provider reads (names only, never values), for the smoke script and docs/MESSAGING.md. */
export const PROVIDER_SETTINGS = {
  email: { none: [], resend: ['RESEND_API_KEY', 'EMAIL_FROM'] },
  sms: { none: [], twilio: ['TWILIO_ACCOUNT_SID', 'TWILIO_API_KEY_SID + TWILIO_API_KEY_SECRET (or TWILIO_AUTH_TOKEN)', 'SMS_FROM'], clickatell: ['CLICKATELL_API_KEY', 'SMS_FROM (optional)'], bulksms: ['BULKSMS_TOKEN', 'SMS_FROM (optional)'] },
};
