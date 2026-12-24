# Reuse check, 16 Dec 2026 (build round, branch wip/build-2026-12-16)
Library checked: re-usable-component CATALOG.md and NAMING.md (main 1cf8244).

part · closest component · USE / MODIFY / BUILD · why
- public-repo name scrub · automations/public-private-split-check-script 1.0.0 · USE (as a method) · the check is for build outputs; here the fix was text edits in tracked files, found by grep; no new code
- two-step approval proof · business/approval-gate-chain-rule 1.0.0 · USE (not ported) · the app's own `src/workflow.mjs` already holds the two-gate table; only tests were added, no second rule engine
- client install checklist · rules/user-guide-template (deployment section) · USE · plain document, no code
- demo reset (`database/supabase/002_demo_reset.sql`, seed trips as `transport_demo_seed_rides()`) · data/seed-once-marker-helper 1.1.0 + ui/test-tools-gate · MODIFY · the seed already ran once; the reset needs a demo-only guard (refuse when any real address exists) and the seed trips as a callable function

## Night 2 (16 Dec 2026, evening): messaging
Library checked again: re-usable-component CATALOG.md and NAMING.md (wip/build-2026-12-16 3197d65); `tools/find.py` not run (reading the catalog was enough to place each part).

part · closest component · USE / MODIFY / BUILD · why
- trip message thread (store, API, who may read and write) · ui/client-portal-widgets 1.3.0 (message thread) + data/checklist-engine-schema (notes thread) · BUILD · both are React or tied to their own schema; TripDesk is plain JavaScript with three stores (demo, Supabase, MariaDB) and its own "people on the trip" rule, so the thread is a small app part on the existing `transport_*` pattern
- notice to the others on the trip, words kept behind the sign-in · email/message-channels-kit 1.3.0 + integrations/email-sms-messaging delivery mode (already pinned in lib/) · USE · the existing `notify()` sends the in-app notice and, with NOTIFY=messages, the kit's notification template through COMMS_MODE; only the wording is new (no message text in any notice, email or SMS: rule E3)
- email and SMS provider slot, off by default · integrations/email-sms-messaging 1.9.0 `src/providers.ts` (provider registry, not-configured falls back) · MODIFY (port) · the registry pattern ported to plain JavaScript in `src/providers.mjs` with only `none` wired; no real provider ported because the choice is the owner's (PLAN.md Q5); the library has no plain-JS registry yet
- send-once on a double press · integrations/email-sms-messaging send-once (claim before send) · USE (as a method) · same idea at the message level: the same writer and words within 30 s returns the first message and tells nobody again
- unread notices per trip, mark one trip read · ui/notification-inbox-panel 1.0.0 · USE (as a method, not ported) · React panel; the vanilla page keeps its notice card and gains an unread count and per-trip mark-read on the same API shape (unread count, mark read)
- recorded-not-sent label in the message log · ui/failed-messages-view 1.0.0 · USE (as a method) · the log marks messages from the `none` provider as "Test: not sent", so a recording is never read as a delivery
- 003 migration (Supabase) and 005 (MariaDB) · the app's own 001 / 003_settings pattern · USE · same RLS (server writes, admin reads), same idempotent style; proved on local Postgres (tests/trip-messages-sql.test.mjs)
- "My work" order and Needs you now section · rules/workflow-operation-rule (W3) + business/approval-gate-chain-rule · USE (as the rule) · the order is a 10-line pure function over the app's own action table (`workOrder` in `src/workflow.mjs`); no library component sorts a role's list
- docs/WORKFLOW-MAP.md · rules/workflow-operation-rule (W2 template) · USE · document only
- parts (rotables) list: how many, which part, reference · data/item-list-intake-script 1.0.1 (`split_line`, "nothing guessed") + ui/step-form-wizard 1.1.0 (repeat groups) · MODIFY (port) · the line reader is ported to plain JavaScript in `src/items.mjs` (same rules: "2 x", "x 2", "2 off", "qty: 2"; a size like 3x2 is not a quantity; a missing quantity stays missing); the wizard is React, so its repeat-group idea is drawn as plain rows with Add another part / Remove part. No database change: canonical lines in the existing `items` column
- POPIA pack (records of processing, table list, retention, privacy notice draft) · data/popia-ropa-and-data-dictionary-generator 1.0.0 · USE (as the method, not vendored) · its TypeScript imports a folder path plain Node cannot load and needs a database read; the pack is written by hand from the SQL files and `tests/popia-pack.test.mjs` keeps its one guarantee (no table without a stated purpose). ui/popia-request-screens and business/popia-request-clock are named for a later build (decision)
- retention also removes trip notices · data/popia-retention-and-access-request 1.1.0 (clear personal fields after the period) · USE (as the rule) · the app's own anonymiseRides in three stores; notices repeat the addresses, so they are deleted

## Night 3 (17 Dec 2026)
Library checked again: re-usable-component CATALOG.md and NAMING.md (3197d65).

part · closest component · USE / MODIFY / BUILD · why
- hand-off notices to the next role (new request, endorsed, declined, requester cancelled) · rules/workflow-operation-rule (W2) + the app's own `notify()` on email/message-channels-kit and the delivery mode · USE · a role lookup and four lines of wording on the existing notice path; no new sender, no second notice system (data/pipeline-board-schema notifies assignees but is a SQL board, not this app's flow)
- private-word guard for the public repo (client name parts, a person's name, the old host) · automations/public-private-split-check-script 1.0.0 (`leakedStrings`) + ui/brand-leak-scan-script 1.0.0 (stale exemptions) · MODIFY (port) · both take the words in plain text, which would publish them again; `scripts/private-words-check.mjs` takes SHA-256 hashes of one- and two-word phrases, reads PDFs with pdftotext when present, and fails on a stale "known" entry
- guide pack v0.5 rebuild · rules/user-guide-template pack (build_pack.py) + email/document-style-kit + email/document-standard-checker · USE · run unchanged from a temporary copy of the kit; its two PDF packages were borrowed read-only from another local clone (no install)
- server time zone (trip sheet date and number year, trips CSV "Requested", message date, MariaDB times read back on a non-UTC server) · the shared zone-time helper (src/lib/zoneTime.ts in the recruitment app, proposed to the library as part of email/document-style-kit) · USE (port to .mjs) · same functions in plain JavaScript as src/zone-time.mjs, plus zonedDateTime for the CSV; the library's business/report-distribution-matrix `localParts` does only one part of it

## Night 4 (17 Dec 2026): approval sweep
Library checked again: re-usable-component CATALOG.md and NAMING.md (8ec11ed).

part · closest component · USE / MODIFY / BUILD · why
- requester cannot decide their own trip; endorser cannot also approve · business/approval-gate-chain-rule 1.1.0 (separation_of_duties: preparer cannot approve, one person cannot clear two gates) · MODIFY (plain-JS port) · the rule is Python; `dutyConflict` in `src/workflow.mjs` is the same two checks over the app's own event history, returning the sentence to show
- trip lists closed by default (unknown role sees nothing) · business/object-access-policy-rule 1.1.0 (`decide()` read rule, scopeAll roles, fails closed) · USE (rule ported) · the component is TypeScript with a scope/grant model this app does not have; `rideScope` / `canSeeRide` are its read decision reduced to all / own / assigned / none, used by all three stores and the trip page
- one live trip per driver in the hosted database · data/dispatch-request-schema 1.0.1 ("one active job per provider", partial unique index) · USE (pattern) · `database/supabase/004_one_busy_trip_per_driver.sql`; the rest of that schema (its own tables and claim RPC) would replace this app's tables, so only the index is taken
- a move only from the status it was read in (in-memory store) · the app's own live stores (`WHERE status = ?`) · USE · same guard, no new part
- whole-number input (passenger count, part quantity) · data/item-list-intake-script 1.0.1 (quantities never guessed) · BUILD (5 lines, `src/numbers.mjs`) · no library part reads a count strictly in JavaScript; the money parsers in the catalogue read decimal amounts, not counts


## Round 30 (18 Dec)
- provider wiring · integrations/email-sms-messaging 1.11.0 (providers, smoke) + integrations/checked-message-sender 1.0.0 · USE · pinned in lib/, registered in src/providers.mjs, email path through checkedSender
- client handover documents · rules/user-guide-template 2.4.0 client edition (clientAllowed) · USE · docs/guides/pack/pack-client.json
- acceptance test script · rules/acceptance-test-script-template 1.1.0 · USE · made from the scenarios by scripts/acceptance-script.mjs
- role walk data · ui/guide-steps-test-runner 1.3.0 (role map, hooks as data) · USE · tests/e2e/walk/role-map.json; walk files blocked by a library gap (flip-only roles)
