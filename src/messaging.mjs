// Messages to people (NOTIFY=messages). One message is written once with email/message-channels-kit, checked, and handed to a
// sender wrapped in the integrations/email-sms-messaging delivery mode. COMMS_MODE decides where it goes: off, redirect (the
// default: only to the test inbox / number), allowlist, live (refused outside production). The provider slot (src/providers.mjs, EMAIL_PROVIDER /
// SMS_PROVIDER) is 'none' by default: the base sender only records. Nothing reaches a real person until the owner says yes and a provider is wired in.
import { templates, renderBundle, assertMessageOk } from '../lib/email/message-channels-kit/js/index.js';
import { providerFor } from './providers.mjs';
import { appTimeZone, zonedToday } from './zone-time.mjs';
import { MemoryOutbox, guardSmsSender, assertCommsConfig, startupLine } from '../lib/integrations/email-sms-messaging/js/delivery-mode.js';
import { checkedSender } from '../lib/integrations/checked-message-sender/js/checkedSender.js';

/** The one message a person gets (email and SMS), built and checked exactly as send() does: also used for the guide's
 *  message pictures (scripts/message-previews.mjs). Returns { msg, bundle }, bundle null when the person has no email or phone. */
export function buildMessage({ org, env = process.env, appUrl = env.APP_URL || 'https://transport.example.invalid', now = () => new Date() }, contact, { title, text, reference }) {
  const sender = { name: org.messaging?.fromName ?? org.shortName, designation: 'Transport controller' };
  const msg = templates.notification(org, { recipient: { name: contact.name, email: contact.email, phone: contact.phone }, sender, date: zonedToday(appTimeZone(env), now()), reference },
    { title, text, action: { label: 'Open the trip', url: `${appUrl}/#/trip/${reference ?? ''}`.replace(/\/#\/trip\/$/, '/') }, subject: title, short: `${title}. ${text}`.slice(0, 120) });
  const channels = [contact.email ? 'email' : null, contact.phone ? 'sms' : null].filter(Boolean);
  if (!channels.length) return { msg, bundle: null };
  const bundle = renderBundle(org, msg, channels);
  assertMessageOk(org, bundle);
  return { msg, bundle };
}

export function createMessenger({ org, env = process.env, appUrl = env.APP_URL || 'https://transport.example.invalid', now = () => new Date(), emailProvider, smsProvider }) {
  assertCommsConfig(env, ['email', 'sms']);
  const outbox = new MemoryOutbox();
  const opts = { env, outbox: outbox.log, now };
  // Email goes through integrations/checked-message-sender (build once, check, then the delivery mode decides). It is
  // email-only, so SMS keeps the delivery-mode guard below and the whole bundle is still checked before either is sent.
  const email = checkedSender({ org, env, inner: emailProvider ?? providerFor('email', env), outbox: outbox.log, now, onProblem: 'throw' });
  const sms = guardSmsSender(smsProvider ?? providerFor('sms', env), opts);
  return {
    outbox: outbox.entries, startupLine: () => startupLine(env, ['email', 'sms']),
    /** contact: { name, email?, phone? }. Returns what happened per channel. Never throws for a failed send. */
    async send(contact, { title, text, reference }) {
      const { msg, bundle } = buildMessage({ org, env, appUrl, now }, contact, { title, text, reference });
      if (!bundle) return [];
      const out = [];
      if (bundle.email) { const [r] = await email.send(() => msg, [{ name: contact.name, email: contact.email }]); out.push(['email', { status: r.status, error: r.reason }]); }
      if (bundle.sms) out.push(['sms', await sms.send({ to: contact.phone, text: bundle.sms.text })]);
      return out.map(([channel, r]) => ({ channel, status: r.status, error: r.error }));
    },
  };
}
