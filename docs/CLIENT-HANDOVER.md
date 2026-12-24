# TripDesk client handover pack

What the client receives at handover, how it is made, and what waits on the owner. Nothing here is sent by Claude.

| Part | File | Made with |
|---|---|---|
| Client documents (10): concept, operations guide by role, acceptance test script with sign-off, quick start, who is who, sign-in, scenarios, features, administrator guide, known limits | `docs/guides/pack/pack-client.json` builds them into `docs/guides/pack/out-client/pdf-docx` | `rules/user-guide-template` 2.4.0 client edition |
| Hands-on acceptance test script (Do / Expect / Checked / Result, safety checks, sign-off) | `docs/ACCEPTANCE-TEST-SCRIPT.md` (made from the guide scenarios: `npm run acceptance:script`) | `rules/acceptance-test-script-template` 1.1.0 |
| Install and running guide | `docs/CLIENT-INSTALL.md` | (existing) |

Left out on purpose: the functional specification, build brief and user test guide (internal), the cost model, and the
known issues that carry no client wording.

## Checks (run before every handover build)
- `LIBRARY=<library clone> npm run guide:client:check`: client word check on a temporary ISSUED copy, no files made. 18 Dec: 0 PROBLEM.
- `npm test` includes `tests/handover.test.mjs` (the script is up to date; every safety check names a real test).

## Owner steps (prepared, not done)
1. Read the client edition and the acceptance script; decide who signs the acceptance (client's transport manager).
2. Supply the client's brand file (`docs/guides/pack/org/org.json`); today it is a stand-in brand.
3. In `pack-client.json` set `"status": "ISSUED"`, `approvedBy` and `nextReview`, then `LIBRARY=... npm run guide:client` to make the PDF and Word files.
4. Run the browser walk first so the empty screenshot slots (G-06) are filled.
5. Send the files to the client yourself.
