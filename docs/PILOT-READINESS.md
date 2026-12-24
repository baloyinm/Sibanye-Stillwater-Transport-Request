# Pilot readiness: TripDesk

Written 2 Dec 2026. Only checked items are stated as working. No secrets here.

## What works (proved)
- Live demo: https://transport-hub-demo.vercel.app on the shared Jarvis database (`transport_*` tables, RLS, no service-role key). Proved 2 Dec (builder and closer): requester requests a trip, controller approves and assigns a driver, driver starts and completes it (status completed in the database), supervisor signs in, Requester Two signed in and sees own 3 trips.
- Tests: 37 of 37 end-to-end including a live MariaDB mode, ui walk 0 errors, guide pack 0 PROBLEM, UX gate 0 problems (per builder, 27 Nov).
- Read-only database check 2 Dec: rides at pending 1, approved 1, in progress 1, completed 2, rejected 1, cancelled 1; the event log holds requested, approve, assign, start, complete, reject and cancel events, so each step of the main flow has been done at least once.

## Not built or not verified
- Supervisor: with the default one-step chain the supervisor only reads reports (by design). With `APPROVAL_CHAIN=two` the supervisor endorses or refuses; proved end to end with Driver Two in `tests/settings.test.mjs` (16 Dec). NOT VERIFIED on the hosted demo.
- Hand-off notices (17 Dec): with `NOTIFY` on, the next role is told when a step lands on it (new request, endorsed, driver declined, requester cancelled); `tests/handoff.test.mjs`.
- NOT VERIFIED: reports and places admin on the live demo; live MariaDB mode on a real server (only on a local MariaDB).
- NOT RUN: role-by-role browser walk of the live address in this pass.
- Not built: real email and SMS providers (the provider slot is `none`: record only; the choice is the owner's, docs/MESSAGING.md); porting the PHP site to the pilot host.
- Built, NOT applied on the hosted demo (read-only check 17 Dec: neither the demo-reset functions nor `transport_trip_messages` exist): `database/supabase/002_demo_reset.sql` and `003_trip_messages.sql`. Until 003 is applied the trip page says messages are not set up; everything else works.
- Built 17 Dec, NOT applied: `database/supabase/004_one_busy_trip_per_driver.sql` (one live trip per driver, enforced by the database). A read-only check on 17 Dec found no driver with two live trips, so it can be applied as is. Until then two controllers assigning one driver at the same second could both succeed on the hosted demo; the MariaDB route already locks the driver row.
- Approval sweep 17 Dec: nobody decides their own trip, the endorser does not approve, a double press moves a trip once, unknown roles see no trips, counts read strictly (`tests/approval-sweep.test.mjs`).

## Setting up a real organisation
1. Real data runs on its own hosted store, not the demo database. Set the organisation brand file and places (admin, Places), then users (requester, supervisor, controller, driver) are invited by the controller or admin.
2. Choose the approval chain (one or two steps) in settings; set the retention period (POPIA script, dry run by default).
3. Change the default server passwords and remove the debug scripts on any live server (`docs/DEPLOYMENT.md`).

## Demo reset
`database/supabase/002_demo_reset.sql` (16 Dec, proved on a local Postgres in `tests/demo-reset.test.mjs`): the owner or an admin resets the demo trips; it refuses when any real address exists. Not applied on the hosted demo yet (owner). No scheduled reset. The pilot must use its own store, never the demo tables.

## Support
First line: the owner. Guides: in-app User guide and 13 PDFs (`docs/guides/`).

## Data and POPIA
Trips hold names, employee numbers, sites, pickup and destination addresses and phone numbers. A retention script exists (dry run first). Needed before real data: Information Officer review of the draft `docs/POPIA-PACK.md` (records of processing, retention, privacy notice wording), a decision on who may see which trips. The repository is public and its name carries a client name; see the DECISION-NEEDED line. File contents are guarded: `tests/private-words.test.mjs` fails if any file (PDFs included, when pdftotext is installed) repeats the client name, a person's name or the old host; it holds only hashes.

## Cost
No cost model file in this repo. Pointer: Vercel and Supabase demo cost is carried in the shared demo cost line (see `docs/COST-MODEL.md` in the EEMS repo for the shared demo estimate).

## Owner decisions
See the DECISION-NEEDED lines in `docs/hub/status/transport-hub.md` in jarvis.

## Demo-ready check (2026-12-08)
- Tests: 39 pass, 2 skipped. Migrations replay clean on an empty Postgres 16; RLS on all 9 tables; tenant isolation probed with set role and JWT claims.
- gitleaks clean; npm audit clean; ux_audit 0 problems.
- Guide pack v0.4 built with --strict: 13 documents, 0 PROBLEM, 1 info WARN (S-02 step 3 label empty).
- NOT RUN: browser guide walk screenshots, ux_render_check at 390 and 1440 (cloud browser limits and low memory), GitHub Actions (BLOCKED, owner: billing).
- Hosting: Vercel demo exists; not redeployed in this pass; protection untouched.
- Waiting on owner: Actions billing, go-live decisions. Not live; no real data.

## Update 2026-12-17
- Tests: 71 pass, 1 skipped (live MariaDB store: needs a server). Private-word guard and hand-off notice tests added.
- Guide pack v0.5 rebuilt with --strict: 13 documents, 0 PROBLEM, 0 NOT RUN, 5 WARN (S-02 step 3 label empty; four S-06 screenshot slots empty until the browser guide walk runs). The owner's name is gone from the published PDFs (now "Project owner").
- NOT RUN: browser walk per role, S-06 screenshots, ux_render_check (no browser in the cloud workspace).
