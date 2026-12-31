# TripDesk · improvement plan · 31 Dec 2026 (round 52)

Owner's brief (31 Dec): every app usable, efficient and scalable, best practices applied, working in the Showroom.

## Built tonight (in priority order)
| # | Item | Area | Done |
|---|---|---|---|
| 1 | **Reports were cut at 500 trips.** The summary and the trips download read the 500-row work list and then kept the date range, so a busy month (or a year) counted only the newest 500 trips without saying so. Now `listRides(user, { report: true, from, to })` filters the dates in the database and reads every trip in the range in pages of 1,000 (Supabase store; the MariaDB store filters the range with no 500 cap). | Correctness, scalable | yes, 2 tests |
| 2 | **The POPIA retention run could never reach old trips.** `scripts/retention.mjs` looked for trips past the keep period inside the newest 500, which never holds them once a site has more than 500 trips. It now reads the trips created before the cut-off. | Correctness, POPIA | yes, 1 test |
| 3 | Security headers: HSTS and Permissions-Policy (location for the app only) added; the CSP now also sets `base-uri 'none'`, `object-src 'none'` and `form-action 'self'`. | Best practice | yes |
| 4 | Indexes: `database/supabase/fixes/2026-12-31-indexes.sql` (REVIEWED, NOT APPLIED; tested twice on a throw-away Postgres): trips by created_at (no such index on live, read-only check 31 Dec), per requester and per driver, and notices newest first. | Scalable | file only |

## Usable (checked)
- One next step per role on the work list (`workOrder`): approve, assign, start, finish. The double-press guard (round 43) stays.
- Phone first PWA; the sign-in page follows the standard. Errors are plain words with the field named (`422 { errors }`).
- Next: the work list shows the newest 500 trips with no "older trips" link. Add `?before=<created_at>` paging when a site passes 500 open and recent trips.

## Efficient
- No framework, small static files, one API function. The trip list reads names in the same request (embedded profiles and drivers), so there is no lookup per trip.

## Scalable
- Done: items 1, 2 and 4. Sign-in attempts are rate limited in the database (`transport_auth_rate_limits`).
- Next: clear expired rows from `transport_sessions` and `transport_auth_rate_limits` on the retention run.

## Best practices
- Input checks on every write (`validateNewRide`, places, settings). Database errors are logged on the server; the page gets plain words.
- Tests: `npm test` (116 pass, 4 skipped without a database), `npm run build`.

## Still open from the gap plan
- CLAUDE: none left (the waiting-trips dates file was written in round 51).
- OWNER: the email and SMS providers; migrations 002 and 003 on the demo database; step 2, then the dates file and this index file; issue the client edition (DRAFT); the organisation brand file; Information Officer review of the 730-day keep period; yes to add `@playwright/test`; merge and redeploy.
