# Design log (rule G4)

Design System for this brand: none drawn in Claude Design yet. The pages use the app's own tokens (`public/app.css`) with the
kit's plain sign-in shell, header and footer and info page (`ui/white-label-ui-kit` 1.32.0, byte copies in `public/`,
listed in `lib.json` / HAND-COPIES).

One line per screen. A new screen needs a design link, `skipped: <reason>`, or `waived: owner <date>`.
Format: `- <date> · <screen file> · design: <link> | skipped: <reason> | waived: owner <date> · side-by-side: <date or NOT RUN>`

- 2026-12-29 · public/index.html (sign-in, My trips, All trips, Request a trip, trip page, Reports, Places, User guide; drawn by public/app.js) · skipped: existing screens from kit parts; round 42 changed only headings (one h1 per view) and times (SAST) · side-by-side: NOT RUN (no board)
- 2026-12-29 · public/help.html (Help) · skipped: kit-template info page (`info-page.mjs`) · side-by-side: n/a
- 2026-12-29 · public/privacy.html (Privacy) · skipped: kit-template info page (`info-page.mjs`) · side-by-side: n/a
- 2026-12-29 · scripts/message-previews.mjs (email and SMS notices, guide pictures) · skipped: the library message template (`email/message-channels-kit` notification), no new part · side-by-side: n/a
