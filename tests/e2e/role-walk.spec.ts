// TripDesk role walk (ui/guide-steps-test-runner 1.5.0, copied unchanged to lib/ui/guide-steps-test-runner).
// Walk files: node scripts/role-walk.mjs. Browser run (owner's booked browser step, needs @playwright/test and Chromium):
//   WALK=role-walk.json npx playwright test tests/e2e/role-walk.spec.ts        (default server)
//   WALK=role-walk-two.json npx playwright test tests/e2e/role-walk.spec.ts    (APPROVAL_CHAIN=two, DRIVER_ACCEPT=accept)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerRoleWalkTests } from "../../lib/ui/guide-steps-test-runner/role-walk";

const here = path.dirname(fileURLToPath(import.meta.url));
const walk = process.env.WALK || "role-walk.json";
const out = path.join(here, "out", walk.replace(/\.json$/, ""));

registerRoleWalkTests({
  walk: path.join(here, "walk", walk),
  screenshotDir: path.join(out, "role-images"),
  resultsFile: path.join(out, "role-walk.json"),
  shotsFile: path.join(out, "role-shots.json"),
  summaryFile: path.join(out, "role-walk-summary.json"),
});
