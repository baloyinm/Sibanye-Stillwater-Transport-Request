// Email and SMS provider slot: off ("none") by default, no provider key in the repo, a real provider is the owner's choice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings } from '../src/settings.mjs';
import { loadOrg } from '../src/org.mjs';
import { createMessenger } from '../src/messaging.mjs';
import { registerProvider, providerFor, chosenProvider, providerNames, RECORDED } from '../src/providers.mjs';

test('default is none: the sender only records', async () => {
  assert.equal(chosenProvider('email', {}), 'none'); assert.equal(chosenProvider('sms', {}), 'none');
  const s = loadSettings({}); assert.equal(s.emailProvider, 'none'); assert.equal(s.smsProvider, 'none');
  assert.deepEqual(await providerFor('email', {}).send({ to: 'x@example.test' }), { status: 'sent', providerId: RECORDED });
});
test('a provider that is not wired in stops the start-up with a plain reason', () => {
  assert.throws(() => loadSettings({ EMAIL_PROVIDER: 'some-provider' }), /EMAIL_PROVIDER=some-provider is not wired.*owner's choice/);
  assert.throws(() => loadSettings({ SMS_PROVIDER: 'other' }), /SMS_PROVIDER=other is not wired/);
});
test('a wired provider with its key missing falls back to recording; with its key it is used, still inside the delivery mode', async () => {
  const sent = [];
  registerProvider('email', 'test-relay', (env) => (env.TEST_RELAY_KEY ? { name: 'test-relay', async send(m) { sent.push(m); return { status: 'sent', providerId: 'relay-1' }; } } : null));
  assert.ok(providerNames('email').includes('test-relay'));
  assert.equal(providerFor('email', { EMAIL_PROVIDER: 'test-relay' }).name, 'email-recorder', 'no key: record only');
  const env = { EMAIL_PROVIDER: 'test-relay', TEST_RELAY_KEY: 'test-key-001', COMMS_REDIRECT_EMAIL: 'inbox@example.test' };
  const m = createMessenger({ org: loadOrg({}), env });
  const r = await m.send({ name: 'Demo Requester', email: 'requester1@example.test' }, { title: 'Transport trip update', text: 'Your trip was approved.', reference: 'r-1' });
  assert.deepEqual(r.map((x) => [x.channel, x.status]), [['email', 'sent']]);
  assert.equal(sent.length, 1); assert.deepEqual([].concat(sent[0].to), ['inbox@example.test'], 'redirect still decides: test inbox only');
  assert.match(sent[0].subject, /^\[TEST to requester1@example\.test\]/);
});

// 18 Dec: library providers wired in ready (integrations/email-sms-messaging 1.11.0), email through checked-message-sender.
import { main as smokeMain } from '../scripts/comms-smoke.mjs';
const withFetch = async (fake, fn) => { const real = globalThis.fetch; globalThis.fetch = fake; try { return await fn(); } finally { globalThis.fetch = real; } };

test('library providers are wired but none is chosen; each needs its own key from the environment', () => {
  for (const n of ['resend']) assert.ok(providerNames('email').includes(n));
  for (const n of ['twilio', 'clickatell', 'bulksms']) assert.ok(providerNames('sms').includes(n));
  assert.equal(loadSettings({}).emailProvider, 'none');
  assert.equal(providerFor('email', { EMAIL_PROVIDER: 'resend' }).name, 'email-recorder', 'no key: record only');
  assert.equal(providerFor('sms', { SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC-test' }).name, 'sms-recorder', 'half the settings: record only');
  assert.equal(providerFor('email', { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'test-not-a-key', EMAIL_FROM: 'Transport <transport@example.test>' }).name, 'resend');
});
test('an SMS provider gets a full number: a local number on file is given the country code; a broken one is not sent', async () => {
  const calls = [];
  await withFetch(async (url, init) => { calls.push({ url: String(url), body: JSON.parse(init.body) }); return new Response(JSON.stringify({ messages: [{ apiMessageId: 'm-1', accepted: true }] }), { status: 202 }); }, async () => {
    const s = providerFor('sms', { SMS_PROVIDER: 'clickatell', CLICKATELL_API_KEY: 'test-not-a-key' }); // made inside: the provider keeps the fetch it was made with
    const r = await s.send({ to: '082 000 0001', text: 'Test' });
    assert.equal(r.status, 'sent');
    assert.match(JSON.stringify(calls[0].body), /27820000001/);
    assert.equal((await s.send({ to: '12', text: 'Test' })).status, 'failed');
    assert.equal(calls.length, 1, 'a broken number never reaches the provider');
  });
});
test('email goes through the checked sender: a message carrying an ID number never reaches the provider', async () => {
  const sent = [];
  const m = createMessenger({ org: loadOrg({}), env: { COMMS_REDIRECT_EMAIL: 'inbox@example.test' }, emailProvider: { name: 'fake', async send(x) { sent.push(x); return { status: 'sent' }; } }, smsProvider: { name: 'fake-sms', async send() { return { status: 'sent' }; } } });
  await assert.rejects(m.send({ name: 'Demo Requester', email: 'requester1@example.test' }, { title: 'Transport trip update', text: 'ID 8001015009087 on file.', reference: 'r-1' }));
  assert.equal(sent.length, 0);
  const ok = await m.send({ name: 'Demo Requester', email: 'requester1@example.test' }, { title: 'Transport trip update', text: 'Your trip was approved.', reference: 'r-1' });
  assert.deepEqual(ok.map((x) => [x.channel, x.status]), [['email', 'sent']]);
  const none = createMessenger({ org: loadOrg({}), env: {}, emailProvider: { name: 'fake', async send(x) { sent.push(x); return { status: 'sent' }; } } });
  const r = await none.send({ name: 'Demo Requester', email: 'requester1@example.test' }, { title: 'Transport trip update', text: 'Your trip was approved.', reference: 'r-1' });
  assert.equal(r[0].status, 'blocked', 'no test inbox set: blocked, never sent to the real person');
  assert.equal(sent.length, 1);
});
test('comms smoke: plans by default and says "no provider" for the recorder; --send in redirect reaches only the test inbox', async () => {
  const out = []; const log = (l) => out.push(l);
  assert.equal(await smokeMain([], { COMMS_REDIRECT_EMAIL: 'inbox@example.test' }, log), 0);
  const text = out.join('\n');
  assert.match(text, /smoke plan: nothing was sent/); assert.match(text, /no provider configured/);
  assert.doesNotMatch(text, /inbox@example\.test/, 'no address in the report');
  out.length = 0;
  const calls = [];
  const env = { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'test-not-a-key', EMAIL_FROM: 'Transport <transport@example.test>', COMMS_REDIRECT_EMAIL: 'inbox@example.test' };
  const code = await withFetch(async (url, init) => { calls.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: 'e-1' }), { status: 200 }); }, () => smokeMain(['--send'], env, log));
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].to, ['inbox@example.test']);
  assert.match(out.join('\n'), /email\s+redirect\s+redirect\s+SENT/);
  assert.equal(code, 1, 'SMS has no provider, so the smoke says PROBLEM');
});
