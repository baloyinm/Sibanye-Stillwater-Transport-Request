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
