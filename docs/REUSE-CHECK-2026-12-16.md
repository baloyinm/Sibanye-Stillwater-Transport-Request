# Reuse check, 16 Dec 2026 (build round, branch wip/build-2026-12-16)
Library checked: re-usable-component CATALOG.md and NAMING.md (main 1cf8244).

part · closest component · USE / MODIFY / BUILD · why
- public-repo name scrub · automations/public-private-split-check-script 1.0.0 · USE (as a method) · the check is for build outputs; here the fix was text edits in tracked files, found by grep; no new code
- two-step approval proof · business/approval-gate-chain-rule 1.0.0 · USE (not ported) · the app's own `src/workflow.mjs` already holds the two-gate table; only tests were added, no second rule engine
- client install checklist · rules/user-guide-template (deployment section) · USE · plain document, no code
