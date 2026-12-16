# Demo sign-in (public demo only)

Open the demo address. The sign-in page lists six invented people; tap one and you are signed in. The shared demo password stays on the server; one tap does the sign-in.

| Tap | Role | What to try |
|---|---|---|
| Demo Requester One / Two | Requester | Request a trip, watch its status |
| Demo Supervisor | Supervisor | Endorse a trip (only if the two-step approval setting is on) |
| Demo Controller | Controller | Approve or reject, assign a driver, reports, places |
| Demo Driver One / Two | Driver | Start the trip, mark it complete |

Main flow: Requester One requests a trip, the Controller approves and assigns Driver One, Driver One starts and completes it. Nothing is sent to anyone: messages stay off in the demo. The live address is protected by Vercel sign-in until the owner opens it.

## Demo reset (written 16 Dec 2026, not applied)
`database/supabase/002_demo_reset.sql` (after `001` and `demo_seed.sql`) adds `select public.transport_demo_reset();`. It removes all
trips, events, notices and sessions, frees both demo drivers and adds the six demo trips back; people and places stay. Only the
project owner or a transport admin may run it, and it refuses while any person has an address outside example.test. The nightly
pg_cron line at the end of the file is commented out. Proof: `node --test tests/demo-reset.test.mjs` (throwaway local Postgres).
