# Go-live gap sheet: the demo database (transport-hub-demo on the shared Supabase project)

Made by `tools/go_live_gaps.sh` with the library's own `data/supabase-install-check-sql` 1.1.0 (`render_check.py
--recorded`: the repo's `database/supabase/*.sql` against what the shared project has recorded), run from a library checkout,
names only, offline. Result: `GAPS.txt`; `tests/go-live-gaps.test.mjs` checks it is current when LIBRARY is set.

Input `recorded-live.json`: from the read-only check of 21 Dec 2026 (round 32 plan), only `transport_tables_v1` (our 001) is
recorded. `demo_seed.sql` is the made-up practice data, run once by the owner's SQL access, not as a recorded migration, so its line is
expected. Refresh the list with a read-only migrations list once the shared project answers again (HTTP 402 today).
The round 32 names check found no setting missing on the Vercel project transport-hub-demo.

## The order (owner steps from owner-steps-2026-12-18.md)
1. Step 3: back up the shared database once.
2. Step 39: apply 002, 003, 004 in order on the demo database (SQL editor; each is safe to run twice; before 004 run its
   read-only check at the top of the file, which must return no rows).
3. Step 1: merge and redeploy the branch (the page knows the new trip messages and the one-trip-per-driver answer).
4. Steps 10, 46, 47, 14: email and SMS accounts, cost-centre and read rules, issue the client pack, make the repo private.
