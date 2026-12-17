# Library candidates (not published; no lock taken)
- 2026-11-26 · CSV export with formula-injection guard (`src/reports.mjs` csvCell/toCsv) · ADD data/csv-safe-export-helper · any app with a controller download · done 2026-11-26 388a69c
- 2026-11-26 · Retention / anonymise finished records by age, dry run first (`src/retention.mjs`, `scripts/retention.mjs`) · ADD business/popia-retention-anonymiser · POPIA need in every app with personal data
- 2026-11-26 · Workflow transition table + role test pattern (`src/workflow.mjs`, `tests/workflow.test.mjs`) · MODIFY data/dispatch-request-schema (add JS rules) · currently only a design reference
- 2026-11-26 · Node CI workflow (build, test, audit, gitleaks) · ADD automations/node-ci-workflow-template · every Node project needs it · done 2026-11-26 70d8d85
- 2026-11-26 · Controller reports + places admin screens (plain JS) · MODIFY ui/white-label-ui-kit (list/form patterns) · avoid parallel kits
- 2026-11-26 · Settings-driven workflow table (approval chain, driver accept) · MODIFY data/dispatch-request-schema · one rule table built from settings
- 2026-11-26 · OSRM road route client with fallback (`lib/routing.mjs`) · ADD integrations/osrm-road-route-client · any app wanting road km and minutes
- 2026-11-26 · Playwright role walk of a full workflow with all settings (`tests/e2e/ui-walk.py`) · ADD ui/role-walk-template · proof pattern for rule W5
- 2026-11-26 · Multi-role guide walker (reads pack scenarios, signs in per step, screenshots) · MODIFY ui/guide-steps-test-runner · it cannot switch role inside one scenario
- 2026-11-27 · Plain-JavaScript builds of message-channels-kit, delivery-mode and document-style-kit html path · MODIFY email/message-channels-kit, integrations/email-sms-messaging, email/document-style-kit · three plain-JS projects (this one, rides) vendor them by hand
2026-12-02 · bars() plain-DOM bar list · MODIFY ui/kpi-dashboard-cards · app is vanilla JS, ported by hand
- 2026-12-16 · Plain-JavaScript provider registry (`src/providers.mjs`: register, chosen-at-start-up check, missing key falls back to a recorder, RECORDED label) · MODIFY integrations/email-sms-messaging (add js/providers.js) · plain-JS apps cannot use src/providers.ts without a TypeScript step
- 2026-12-16 · Trip/record message thread for plain-JS apps (who may read is the record's own rule; notice never carries the words; send-once on double press; per-record mark-read) · ADD data/record-message-thread-helper (or MODIFY ui/client-portal-widgets with a plain-DOM thread) · TripDesk `src/app.mjs` postTripMessage + `public/app.js` threadCard
- 2026-12-16 · Plain-JavaScript item line reader with canonical "N x part [ref R]" lines and form-row checks (`src/items.mjs`) · MODIFY data/item-list-intake-script (add js/ twin of split_line, parity test) · plain-JS apps take item lists too
- 2026-12-17 · Private-word guard with hashed words (`scripts/private-words-check.mjs`: one- and two-word SHA-256 matches, PDFs via pdftotext, stale "known" entries fail) · MODIFY automations/public-private-split-check-script (add a hashes option) · any public repo that must not repeat a client or person name
