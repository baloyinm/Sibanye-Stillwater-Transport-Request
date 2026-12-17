# Messaging in TripDesk

Three parts, from the inside out. Nothing in this file needs a provider key, and nothing reaches a real person by default.

## 1. Messages on a trip (in the app)
- Every trip has a **Messages** card. The people on that trip may read it and write in it: the requester who asked for it,
  the driver assigned to it, the controller, and the supervisor. Nobody else can see it (a person not on the trip gets
  "That trip was not found").
- A message is 1 to 1000 characters. A second press of **Send message** within 30 seconds with the same words keeps the
  first message and tells nobody again. A trip holds at most 200 messages.
- When a trip is anonymised by the retention script, its message words become `[removed]` and it takes no new messages.
- Setting: `TRIP_MESSAGES=on` (default) or `off`.
- API: `GET /api/rides/:id/messages`, `POST /api/rides/:id/messages { text }`; the trip itself (`GET /api/rides/:id`)
  carries `messages` and `canWrite`.
- Database: `database/supabase/003_trip_messages.sql` (hosted demo or own Supabase) or `database/005_trip_messages.sql`
  (MariaDB). **Not applied yet.** Until it is, the trip page says "Trip messages are not set up on this server yet" and
  writing answers 503; everything else keeps working.

## 2. Notices (in the app)
- With `NOTIFY=inapp` or `messages`, the people on a trip get a notice at each workflow step, and when someone writes a
  message (who wrote, on which trip, never the words). Who is told: the requester and the assigned driver; the controller
  when someone else writes; the supervisor too while a trip waits for endorsement (`APPROVAL_CHAIN=two`).
- Hand-off notices (17 Dec): when the next step belongs to a role, everyone in that role is told, never the person who
  acted. New request: the controllers (or the supervisors when `APPROVAL_CHAIN=two`). Endorsed: the controllers. Driver
  declined: the controllers. Requester cancelled: the controllers. Tests: `tests/handoff.test.mjs`.
- The trip list shows the unread count, an **Open trip** link on each notice and a **New notice** chip on the trip.
  Opening a trip reads its notices; **Mark all notices as read** reads the rest.
- With `NOTIFY=off` (default) there are no notices; messages are still on the trip page.

## 3. Email and SMS (off by default)
- Only with `NOTIFY=messages`. Each notice is built once with `email/message-channels-kit` (notification template, Org
  settings), checked (`assertMessageOk`), then passed through the delivery mode of `integrations/email-sms-messaging`:
  `COMMS_MODE` = `off` | `redirect` (default: test inbox `COMMS_REDIRECT_EMAIL` and test number `COMMS_REDIRECT_PHONE`
  only; blocked when they are empty) | `allowlist` | `live` (refused unless `COMMS_ENVIRONMENT=production`).
- **Provider slot** (`src/providers.mjs`): `EMAIL_PROVIDER` and `SMS_PROVIDER`, default `none`, which records the message
  and sends nothing. The message log (Reports, Messages sent) labels those as "Test: not sent (no provider connected)".
  Any other name stops the app at start-up until that provider is wired in.

## Owner decisions (PLAN.md Q5)
1. Which email provider and which SMS provider (or none). Each has a monthly cost and needs an account in the client's
   name or ours.
2. Which steps should send email or SMS, not only an in-app notice (today: every notice when `NOTIFY=messages`).
3. Whether trip messages may be read by every controller and supervisor (today) or only the one handling the trip.

## Wiring a provider after the owner has chosen
1. In `src/providers.mjs`, `registerProvider('email' | 'sms', '<name>', (env) => ...)`. The maker reads its key from the
   environment, never from the repo, and returns `null` when the key is missing (the app then only records). Its
   `send(m)` never throws and answers `{ status: 'sent' | 'failed' | 'not_configured', providerId?, error? }`. Port the
   provider from `integrations/email-sms-messaging/src` in the library rather than writing a new one.
2. Add a test with a fake fetch (see `tests/providers.test.mjs`).
3. Follow the library's `SWITCH-OVER.md`: run in `redirect` first, then `allowlist` with the pilot's own addresses, and
   only then `live`, on the owner's yes.
