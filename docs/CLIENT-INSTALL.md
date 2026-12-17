# Client install (two routes side by side)

Written 16 Dec 2026. A client's data lives only in the client's own store: their MariaDB server **or** their own Supabase project. Never the vendor's shared demo project, and never two clients in one store. Every value in angle brackets is typed by the operator on the host, never committed.

| Step | Route A: client's MariaDB (Node 22 on a VPS or cPanel Node app) | Route B: client's own Supabase + Vercel |
|---|---|---|
| 1. Decide settings | Answer PLAN.md Q1-Q10 (approval chain, places, cost centre, vehicle types, driver accept, notifications, routing, tracking, parts, retention). Each answer is one setting in `.env.example`. | Same. |
| 2. Database | Empty MariaDB database and an account that may only touch it. Run in order: `database/schema.mariadb.sql`, `002_request_workflow.sql`, `003_settings.sql`, `004_contact_phone.sql`, `005_trip_messages.sql`. | New Supabase project. Run the shared foundation (`apps_registry`, `apps_user_roles`) from the library's `data/shared-supabase-multi-app-foundation`, then `database/supabase/001_transport_tables.sql`, `003_trip_messages.sql` and `004_one_busy_trip_per_driver.sql`. **Do not run `demo_seed.sql` or `002_demo_reset.sql`** (demo only; the reset refuses to run once any real address is present). |
| 3. Server account | Not needed (the app connects with the database account). | Dashboard > Auth > Add user (the server login, own strong password), then give it role `server` for app `transport` in `apps_user_roles`. Sign-ups off, leaked-password protection on. |
| 4. People and places | `templates/people.csv` and `templates/places.csv` copied to `data/import/` (git-ignored), `node scripts/import.mjs --check`, then the import (see MIGRATION.md). Temporary passwords are hashed; people change them at first sign-in. | Same import files; load the generated rows into `transport_users` / `transport_places` through the SQL editor. |
| 5. Environment on the host | `DATA_MODE=live`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `ALLOWED_ORIGINS`, `APP_URL`, `TRUST_PROXY` if behind a proxy, `APP_TIME_ZONE` (default Africa/Johannesburg; the server's own zone is never used for dates), plus the Q1-Q10 settings. | `DATA_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable), `TRANSPORT_SERVER_EMAIL`, `TRANSPORT_SERVER_PASSWORD`, `APP_URL`, `APP_TIME_ZONE` (as left), plus the Q1-Q10 settings. **Leave `DEMO_LOGIN_PASSWORD` unset.** |
| 6. Messages | Start with `COMMS_MODE=redirect` and a test inbox; switch to the allowlist, then `live`, only after a clean week and with the client's own provider account. | Same. |
| 7. Start and check | `npm start` behind HTTPS; run `tests/e2e/ui-walk.py` against a copy first. | Import the repo into the client's Vercel project; check the sign-in page shows no demo panel. |
| 8. Retention | Schedule `node scripts/retention.mjs` (dry run first) with `RETENTION_DAYS` as agreed. | Same, from any scheduler that can run Node. |

## Before go-live (client side)
- Privacy notice and Information Officer review (POPIA) for the people list, trip history and any tracking: draft in `docs/POPIA-PACK.md`.
- Passwords on any previous system rotated before data is moved.
- Who holds the controller (admin) and supervisor roles, in writing.

## Not covered yet
- Old trip history import (format to be agreed).
- A one-command installer; this page is the checklist.
- The report page sends its date range with a fixed +02:00 (South African time) from the browser; a deployment in another zone needs that changed in public/app.js. Everything the server prints uses `APP_TIME_ZONE`.
