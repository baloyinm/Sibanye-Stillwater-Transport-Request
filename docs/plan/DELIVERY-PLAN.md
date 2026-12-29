# Delivery plan (26 Nov 2026). Demo data only; nothing is deployed or sent.

## Where it stands, 30 Dec 2026 (round 51, wip only)
- The sample trips waiting since 2 Dec (demo-r-1 pending, demo-r-2 approved) and the 8 Dec walk trip: `database/supabase/fixes/2026-12-30-move-waiting-sample-trips.sql` (REVIEWED, NOT APPLIED) moves each trip's own times, timeline events and notices so it reads as asked 10 to 60 minutes ago; order inside each trip kept, no status change, nothing deleted. Tested on a throwaway Postgres: 3 trips moved, other rows untouched, a second run changes nothing. Run it after the two 25 Dec files.

## Where it stands, 29 Dec 2026

- Round 43: the four message pictures for the guide (request sent, approved, driver, new message on the trip), built by the app's own message code (`buildMessage` in `src/messaging.mjs`, now shared by sending and the pictures) and photographed with headless Chromium (`scripts/message-previews.mjs`); double press on Assign, Start and Complete proven (`tests/r43-double-press.test.mjs`); workflow map checked against the screens; guide text for page titles and SAST times; design log started.
- Tests: 110 pass; `npm run build` OK; lint 0 problems, 0 warnings. Guide pack 0 PROBLEM (PDF and Word not rendered). The client edition still reports PROBLEMs for its DRAFT status: issuing it is the owner's step.
- Waits on the owner: messaging provider wiring, 002–003 on the demo database, trip dates (B#16/B#17), the client edition's status, merge and redeploy. Not run: the Playwright role walk (@playwright/test is not in this repo's manifest).

## Where it stands, 28 Dec 2026

- Round 42, walk R4 items 37–38 fixed: one h1 per page (the stray TripDesk heading is gone; each view title is the h1) and every time says SAST.
- Library copies: pwa-client 1.11.0, the kit's info page 1.32.0, php-session-auth-guard 1.2.0. List headings in order and every button typed. New role tests (requester, supervisor, controller, driver). The local server now serves .mjs as JavaScript.
- Tests: 109 pass. Walked locally in Chromium at 1440 and 390, light and dark (sign-in and My trips). The guide role walk (`npx playwright test`) is NOT RUN: @playwright/test is not in this repo.
- Waits on the owner: messaging provider wiring, 002–003 on the demo database, trip dates (B#16/B#17), merge and redeploy.

Status key: BUILT = in repo and proven by a test; NEW = built in this delivery; DECISION = needs the owner (PLAN.md questions); NOT BUILT.

## Processes and what each still needs
| # | Process | Exists | Still needed | Acceptance test | Status |
|---|---|---|---|---|---|
| P1 | Sign-in, roles, rate limit | sessions, scrypt, throttle | none | tests/app.test.mjs sign-in | BUILT |
| P2 | Request a trip | form, validation, places | none for first slice | whole-flow, validation tests | BUILT |
| P3 | Approve or reject (reason) | actions | none | reject-needs-reason test | BUILT |
| P4 | Assign driver and vehicle | nearest-free list, busy check | none | double-book test | BUILT |
| P5 | Trip: start, complete, driver position | actions, tracking | none | whole-flow test | BUILT |
| P6 | Cancel / unassign | actions | none | workflow table test | BUILT |
| P7 | Workflow rules proven | covered indirectly | direct tests of every transition by role | tests/workflow.test.mjs | NEW |
| P8 | Reports for the controller | none | summary by status, vehicle, period; CSV export (no personal data beyond names already visible to controller) | tests/reports.test.mjs | NEW |
| P9 | Places management | read-only list | controller adds, edits, deactivates places | tests/places.test.mjs | NEW |
| P10 | POPIA retention | none | script that lists (dry run) or anonymises finished trips older than RETENTION_DAYS | tests/retention.test.mjs | NEW |
| P11 | Pipeline and secrets | none | CI, gitleaks, .env.example | CI run green | NEW (done) |
| P12 | Documents and messages | none generated | notice outbox only (no sending) | DOCUMENT-INVENTORY.md | DECISION (Q5) |
| P13 | Cost centre, approval chain, road distance, rotables, SMS/email, driver accept, geocoding | none | need answers to PLAN.md Q1 to Q10 | n/a | DECISION |
| P14 | Live MariaDB store | written, one integration test | run test against a real MariaDB | tests/live-store.test.mjs (skipped without DB) | NOT VERIFIED |
| P15 | User guide pack (13 documents, screenshots) | none | needs library pack build and walker | n/a | NOT BUILT (library access needed) |
| P16 | Server hardening of the old PHP site | n/a | passwords and debug scripts on the live server | n/a | the owner on the server |

## Reuse check
| Part | Closest library component | Decision | Why |
|---|---|---|---|
| Reports CSV | none found in repo notes (library not read this session) | BUILD small | candidate: data/csv-export-helper, see LIBRARY-TODO.md |
| Places CRUD | data/field-whitelist-update-helper | USE as design (explicit field list) | plain JS |
| Retention | none | BUILD, candidate component | LIBRARY-TODO.md |

## Delivery result (26 Nov 2026)
P7, P8, P9, P10, P11 built and proven: `npm test` 17 pass, 0 fail, 1 skipped (live MariaDB test needs a database). Browser walk of Reports and Places at 390 and 1280 px passed. New screens have not been through the three UX gate checks (NOT RUN). Live store SQL for places and retention is NOT VERIFIED (no MariaDB here). Retention is never run automatically: `RETENTION_DAYS=730 node scripts/retention.mjs` is a dry run, `--apply` changes data; the period is the owner's decision (PLAN.md Q10).

## Round 2 (26 Nov 2026): the ten questions, each behind a setting
All settings are in `src/settings.mjs` and `.env.example`; defaults are the simple choice, so his answer is one line. Each is proven by `tests/settings.test.mjs` (demo store) and, for the data paths, by `tests/live-store.test.mjs` on a real MariaDB 10.11 (run locally with a socket: PASS), plus the browser walk `tests/e2e/ui-walk.py` (390 and 1280 px, light and dark, every setting on: PASS).
| Q | Setting | Built |
|---|---|---|
| 1 approval chain | APPROVAL_CHAIN=single|two (new role `supervisor`) | yes |
| 2 places | PLACES_MODE=list|free | yes (free mode stores no map position, so no distance) |
| 3 vehicle types, cost centre | VEHICLE_TYPES, COST_CENTRE=off|optional|required | yes |
| 4 driver accepts | DRIVER_ACCEPT=auto|accept (status `offered`, actions accept and decline) | yes |
| 5 messages | NOTIFY=off|inapp | in-app only; SMS and email are NOT built and nothing is sent (needs his yes and the messaging kit) |
| 6 road distance and time | ROUTING=road + ROUTING_URL (OSRM-compatible) | yes, proven against a local fake service; falls back to straight line; NOT VERIFIED against a real routing service |
| 7 positions | TRACKING=phone|tracker + TRACKER_TOKEN | yes (tracker posts to /api/tracker/position) |
| 8 PHP or Node | docs/DEPLOYMENT.md | documented; PHP port NOT BUILT |
| 9 parts requests | ROTABLES=off|on (kind parts, item list) | yes |
| 10 retention | RETENTION_DAYS (default 730) | yes; legal review of the period still needed |
Database: `database/003_settings.sql` (needed for supervisor, new statuses, cost centre, parts, notices).

## User guide pack (round 2)
`docs/guides/pack/` holds the 13-document pack (rules/user-guide-template 2.2.0, read-only library clone), built to `out/pdf-docx/` as PDF and DOCX. Build: 0 PROBLEM, 3 WARN (S-02 step 3 is information only; no COST-MODEL.md, an internal tool, rule C5). Four scenarios (S-01 trip, S-02 reject, S-03 reports and places, S-04 two-step approval and driver accept), walked in a real browser by `tests/e2e/guide-walk.py` (19 steps, 0 failures, 19 screenshots, which fill the slots). The library's `ui/guide-steps-test-runner` was NOT used: it signs in once per scenario and these scenarios cross roles; the Python walker does the same checks. The brand on the cover is the library's placeholder (known issue K-05). The in-app "User guide" page is built (round 3), serving PDFs from docs/guides/published.

## Round 3 (27 Nov 2026)
| Item | Built | Proof |
|---|---|---|
| Messages (Q5) email and SMS through `email/message-channels-kit` and the delivery-mode guard | yes: `NOTIFY=messages`, default redirect, blocked with no test inbox, outbox log for the controller, optional phone per user (`database/004_contact_phone.sql`). NO real provider is connected and nothing is sent. | `tests/messaging.test.mjs` (5), live MariaDB `contactOf`, browser walk |
| Documents | yes: trip sheet and parts transport sheet (print HTML) with `email/document-style-kit` | `tests/documents.test.mjs`, document checker |
| Driver accept, road routing, rotables, tracker | already built in round 2; re-proven by the browser walk and tests | `tests/settings.test.mjs`, `tests/e2e/ui-walk.py` |
