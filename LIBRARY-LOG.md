# Library log

| 2026-11-15 | n/a | email/document-style-kit, email/message-channels-kit, integrations/email-sms-messaging | 1.4.0 / 1.1.1 / 1.6.0 | not used: no documents or messages are generated (docs/DOCUMENT-INVENTORY.md) | |

## Events
| Date | Component | Action | Version | This project's commit | Library commit |
|---|---|---|---|---|---|
| 2026-11-14 | data/php-session-auth-guard | USE (Node copy in `lib/`) | 1.1.0 | see git log | ed556b6 |
| 2026-11-14 | business/geo-distance-rule | USE (JavaScript port in `lib/`) | 1.0.0 | see git log | ed556b6 |
| 2026-11-14 | ui/offline-pwa-shell-template | USE (pwa-client, make-sw, make-manifest copied) | 1.3.0 | see git log | ed556b6 |
| 2026-11-14 | ui/theme-contrast-test | USE (helper copied to tests/vendor) | 1.0.0 | see git log | ed556b6 |
| 2026-11-14 | data/dispatch-request-schema | USE (design reference) | 1.0.0 | see git log | ed556b6 |

## Re-audits
| Date | Found | USE | MODIFY | ADD | Notes |
|---|---|---|---|---|---|
| 2026-11-14 | first audit | 3 | 0 | 0 | Small parts built here because library parts are PHP/TypeScript/React; see PLAN.md |

## Waiting for the nightly sweep
- 2026-11-14 · JavaScript build of geo-distance-rule and a plain-JS demo/live data switch · ADD/MODIFY · candidates for the library; not published (no lock taken, other repos not touched in this session)

## Other
- Demo sign-in: ui/demo-quick-login-panel not used (not a Next.js app); plain buttons built, shown only in demo mode.
- Jarvis hub (H1 to H4): BLOCKED: not done in this session (no access to jarvis requested; other repos untouched). Status line and learning note still owed.
- UX gate (2026-11-14): ux_audit.py on public/: 0 problems. ux_render_check.mjs --strict, light and dark, at 320/390/1280px, signed in as controller, requester and driver (list, new trip, trip pages): 0 problems, 0 warnings. theme-contrast-test: 2 tests pass (light, dark). Axe-core not installed: not run. Audit sees one HTML file (screens are drawn by JS), so the rendered check is the real gate.

## 2026-11-26 delivery
- BUILD reports, places admin, retention (see LIBRARY-TODO.md); no library component used or published. Walk at 390 and 1280 px as controller: no sideways scroll, no script errors. ux_audit, ux_render_check, theme-contrast on new screens: NOT RUN.
- 2026-11-26 round 2 UX gate on the new and changed screens (controller, requester, driver; every setting on): ux_audit.py --standard 2 --include-components --strict: 1 screens checked, 0 problems, 0 warnings. ux_render_check.mjs --strict light and dark: 0 problems, 0 warnings on 7 page views. theme-contrast-test: 2 tests pass. Axe-core: NOT RUN.
- 2026-11-26 USE rules/user-guide-template 2.2.0 (read-only clone): pack built, 0 PROBLEM, 3 WARN, 0 NOT RUN; scenario walk tests/e2e/guide-walk.py 0 failures. ui/guide-steps-test-runner: NOT USED (single sign-in per scenario; ours cross roles). Candidate: multi-role walker, see LIBRARY-TODO.md.

## 2026-11-27 round 3
- 2026-11-27 USE email/message-channels-kit 1.2.0 (TypeScript compiled to JavaScript with tsc, relative imports given `.js`, in `lib/message-channels-kit/`; logic unchanged) and integrations/email-sms-messaging 1.6.0 delivery-mode and types (same, `lib/email-sms-messaging/`) · trip update messages, redirect default, outbox. `assertMessageOk` in tests/messaging.test.mjs.
- 2026-11-27 USE email/document-style-kit 1.18.0 (source copied unchanged to `lib/document-style-kit/`: core, format, html, qr, chart, types, builders common/ops/finance; run by Node type stripping) · trip sheet via `buildJobCard` + `renderHtml`. PDF output (pdf-lib) not used: the sheet is print HTML.
- LIBRARY-TODO: MODIFY email/message-channels-kit and document-style-kit to ship plain-JavaScript builds (this project compiled them by hand).
- 2026-11-27 UX gate on new and changed screens (list with User guide button, guide page, trip page with Print trip sheet, new trip, reports with Messages sent; controller, requester, driver; all settings on): ux_audit.py --standard 2 --include-components --strict: 1 screens, 0 problems, 0 warnings. ux_render_check.mjs --strict, light and dark, 320/390/1280: 0 problems, 0 warnings (6 runs x 5 pages). theme-contrast-test: 2 pass. Axe-core: NOT RUN. gitleaks: NOT RUN (not installed here; grep for secrets found only the made-up demo password). npm audit high: 0.
- 2026-11-27 e2e: npm test 37 pass 0 fail (live MariaDB 10.11 included); ui-walk 390/1280 light/dark with NOTIFY=messages: 0 errors; guide walk 5 scenarios 23 steps 0 failures; pack v0.3 build 0 PROBLEM 3 WARN. Document checker on trip sheet: 0 PROBLEM. Published PDFs in docs/guides/published (served by the in-app User guide page).
- 2026-12-02 BUILD integrations/postgrest-server-store 1.0.0 (generic form of src/supabase-store.mjs: one server sign-in, no service-role key, database sessions, one-winner transition) · pushed to the library.
- 2026-12-02 Vercel demo: https://transport-hub-demo.vercel.app (DATA_MODE=supabase, tables transport_* in the shared Jarvis database, RLS). Proven live: requester request, controller approve and assign, driver start and complete (database status completed); supervisor sign-in. NOT VERIFIED on the live URL: Requester Two and Driver Two sign-in, supervisor endorse step, reports page.
- 2026-12-02 USE ui/kpi-dashboard-cards 1.5.0 BarList pattern (ported to plain DOM, the app has no React; 'bars()' in public/app.js) · supervisor and controller reports by status, site, driver. UX gate: ux_audit 0 problems; ux_render_check 0 problems (sign-in page, light/dark not separately), ui-walk 4 runs 0 errors incl. supervisor reports; theme-contrast pass; npm test 37 pass 0 fail 2 skipped (live MariaDB not run here). gitleaks NOT RUN. LIBRARY-TODO: MODIFY ui/kpi-dashboard-cards to ship a plain-DOM BarList.
2026-12-04 · USE-by-port ui/demo-quick-login-panel 1.7.0 idea (own server sign-in: POST /api/demo-login, password server-side) · project TripDesk
2026-12-04 · USE ui/demo-quick-login-panel 1.8.0 idea (demo people as a static file written at build time; sign-in page drawn at once; server calls in parallel; function region fra1)
- 2026-12-16 · USE email/message-channels-kit 1.3.0 (notification template) and integrations/email-sms-messaging 1.9.0 delivery mode for the new-trip-message notice; MODIFY-by-port integrations/email-sms-messaging providers.ts registry into `src/providers.mjs` (LIBRARY-TODO) · commit 067425c. Trip message thread BUILD (LIBRARY-TODO). Checks: npm test 55 pass 0 fail 1 skipped (MariaDB); 003 proved on local Postgres 16; theme-contrast pass; ux_audit 0 problems; ux_render_check NOT RUN and browser walk NOT RUN (no browser here); gitleaks NOT RUN locally.
- 2026-12-17 · USE (rule ported) business/approval-gate-chain-rule 1.1.0 separation of duties as `dutyConflict`; USE (rule ported) business/object-access-policy-rule 1.1.0 read rule as `rideScope`; USE data/dispatch-request-schema 1.0.1 one-active-job index as database/supabase/004 · commit 6760ed6. Checks: npm test 86 pass 0 fail 2 skipped; 004 proved on local Postgres 16. No screen changed (buttons follow the same action list).
- 2026-12-18 · USE integrations/email-sms-messaging 1.11.0 (delivery mode, providers Resend/Twilio/Clickatell/BulkSMS, smoke) and USE integrations/checked-message-sender 1.0.0 (email path), pinned in lib/ from library b1ecc5f · provider slot wired ready, none chosen; `npm run comms:smoke`.
- 2026-12-18 · USE rules/user-guide-template 2.4.0 client edition (clientAllowed, audience client, client known-limit blocks) as docs/guides/pack/pack-client.json; USE rules/acceptance-test-script-template 1.1.0 as docs/ACCEPTANCE-TEST-SCRIPT.md, made from the guide scenarios (scripts/acceptance-script.mjs) · client word check 0 PROBLEM (temporary ISSUED copy, --no-render); PDF render NOT RUN (owner issues).
- 2026-12-18 · USE ui/guide-steps-test-runner 1.3.0 (role map, hooks as plain data, walk-check) vendored in lib/guide-steps-test-runner; tests/e2e/walk/role-map.json made from the guide scenarios by scripts/role-walk.mjs · walk files BLOCKED by a library gap (a roleFlip may only name a role with its own task; the driver and supervisor only act part-way through a trip). Browser walk NOT RUN (no browser here); tests/e2e/guide-walk.py stays the runner meanwhile.
- 2026-12-18 (round 31) · USE, library sync to main 87d80c5: every library copy now sits in the library's own layout under lib/ and is byte-identical (lib/HAND-COPIES.txt, 36 files; tests/vendor-copies.test.mjs = T_VENDOR_05 from dnr-assist). Swaps: message-channels-kit 1.2.0 (own TS compile) → 1.3.0 js/; email-sms-messaging 1.11.0 (resend/types hand-stripped) → 1.13.0 js/; checked-message-sender 1.0.0 (hand-stripped) → 1.3.0 js/; document-style-kit 1.18.0 → 1.21.0; guide-steps-test-runner 1.3.0 → 1.5.0; geo-distance-rule port of 1.0.0 → 1.1.0 geoDistance.mjs; theme-contrast-test 1.0.0 → 1.2.0; php-session-auth-guard 1.1.0 moved only. The role walk files are now made (1.5.0 takes the flip-only driver role): tests/e2e/walk/role-walk.json and role-walk-two.json, walk OK; tests/e2e/role-walk.spec.ts for the browser run (NOT RUN here, no browser).
- 2026-12-22 · USE · round 33, library f68026b · email/message-channels-kit 1.3.0 → 1.3.1 (3 js files), ui/guide-steps-test-runner 1.5.0 → 1.6.0 (3 files; the shot plan now names the acting role, e.g. "driver (task of requester)"); unchanged copies relabelled (document-style-kit 1.22.0, email-sms-messaging 1.14.0) · lib/HAND-COPIES.txt, lib.json
- 2026-12-22 · USE · rules/acceptance-test-script-template 1.2.0 generate.mjs (built in L5 from this app's scripts/acceptance-script.mjs) · lib/rules/acceptance-test-script-template/generate.mjs + docs/acceptance-settings.json; scripts/acceptance-script.mjs removed; output identical except the generated-by line
- 2026-12-22 · USE · data/supabase-install-check-sql 1.1.0 · round 33 · run from the library by tools/go_live_gaps.sh (docs/golive/GAPS.txt: 002-004 not recorded on the demo database); not copied
- 2026-12-28 · round 46 · USE · ui/white-label-ui-kit · 1.33.0 → 1.34.0 @ b1651ea (library wip/r45-kit-current-page) · byte-identical re-sync, 5 kit rows in lib/HAND-COPIES.txt (public/sw.js rebuilt); 1.34.0 adds renderSiteHeader's `current` option (marks the open page with aria-current="page"); this app's pages are unchanged and do not use it yet · 0893247
