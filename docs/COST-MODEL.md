# Cost model: TripDesk (transport hub)

Status: ESTIMATE, written 8 Dec 2026 for the demo-ready pass. Figures are estimates, not quotes. Prices are never set by the model; the owner sets them.
Type: internal / demo tool until a client is signed (rule C5). A price line is added when the first client quote is made.

## Cost to build (to demo-ready)
| Part | Estimate | Note |
|---|---|---|
| App (requests, approvals, dispatch, driver, reports, places, settings) | about 60 builder hours | already built; Sonnet-led with Opus checks |
| Documentation pack (13 documents, screenshots) | about 8 hours | built by `rules/user-guide-template` |
| Testing (41 automated tests, UI walk, UX gate) | about 10 hours | included above in the test files |
| Demo and practice use | 0 extra | uses the shared demo database |

## Cost to run (monthly, demo)
| Item | Estimate |
|---|---|
| Vercel (Hobby, one project) | 0 USD |
| Supabase (shared Jarvis project, `transport_*` tables) | 0 USD extra |
| Messages (email, SMS) | 0 USD: redirect or log-only mode |
| Total demo | 0 USD extra per month |

## Cost to run for a real client (not yet decided)
Own hosting for the Node server and a MariaDB or Supabase project: about 25 to 60 USD a month depending on host (source: public host price lists, not checked today). Email and SMS providers are extra and not connected.

## Value (C5)
Value is hours saved per month for the controller and requesters. NOT VERIFIED: no baseline measured. Owner to supply how many trip requests a month and minutes saved per request before a payback figure is written.

<!-- cost-summary:start -->
Build to demo-ready: see "Cost to build" above (estimate, internal). Monthly running cost of the demo: see "Cost to run" above. Figures are estimates, dated 2026-12-08; prices are never changed by the model.
<!-- cost-summary:end -->

<!-- environments:start -->
Demo environment: hosted demo on Vercel with made-up data and demo sign-in cards, cost counted in "Cost to run". Test environment: local Node server with the repo's invented seed, no cost. No real people's data is used in either.
<!-- environments:end -->
