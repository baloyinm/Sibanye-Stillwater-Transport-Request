// ui/guide-steps-test-runner 1.4.0, role-walk mode: signs in as each role and walks that role's tasks with the guide runner,
// saving one screenshot per step that has a `shot` (into the user-guide pack's slots by default) and a per-role summary.
// Copy guide-steps.ts, role-walk-core.mjs, role-walk-core.d.mts and this file next to your spec, or import them from a shared lib/
// folder (1.4.0: Playwright is loaded from the project, see loadPlaywright in guide-steps.ts). Needs @playwright/test in the project.
import type { Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { playwright, registerGuideTests, resolveLabel, type GuideRunnerSettings, type GuideTask } from "./guide-steps";
import { checkRoleWalk, hookActions, landedOn, routeWithId, signInPlan, summariseWalk, walkSummaryMarkdown, walkTasks, type HookAction, type RoleWalk } from "./role-walk-core.mjs";

const baseTest = playwright.test;
const expect = playwright.expect;

/** 1.4.0: open a route, putting the id from the current address into {id}. */
async function gotoRoute(page: Page, route: string): Promise<void> {
  const r = routeWithId(route, page.url());
  if (!r.ok) throw new Error(`role walk: ${r.problem}`);
  await page.goto(r.route);
}

export type RoleWalkSettings = Omit<GuideRunnerSettings, "tasks" | "taskSetup" | "describeTitle"> & {
  /** The walk, or the path of its JSON file (shape: role-walk.schema.json). */
  walk: RoleWalk | string;
  /** Where the per-role summary goes: `<file>.json` and `<file>.md` beside it (needs `resultsFile`). Default: none. */
  summaryFile?: string;
  /** For signIn.method "custom", or to replace the built-in sign-in: sign in as `role` on `page`. */
  signInAs?: (page: Page, role: string, task: GuideTask) => Promise<void>;
  /** Extra set-up after signing in and opening the task's route (seed storage, close a tour). */
  afterSignIn?: (page: Page, role: string, task: GuideTask) => Promise<void>;
  /** Where sign-in values are read from (default process.env). Only the variable NAMES are in the walk. */
  env?: Record<string, string | undefined>;
};

/** Runs one role's sign-in plan on a page (fresh browser context per test, so each task starts signed out). */
export async function runSignIn(page: Page, walk: RoleWalk, role: string, env: Record<string, string | undefined>, timeoutMs = 8000): Promise<void> {
  const plan = signInPlan(walk, role, env);
  if (!plan.ok) throw new Error(`role walk: ${plan.problem}`);
  for (const a of plan.actions) {
    if ("goto" in a) await page.goto(a.goto);
    else if ("clickIfPresent" in a) { const l = await resolveLabel(page, a.clickIfPresent, 1500).catch(() => null); if (l) await l.click(); }
    else if ("click" in a) await (await resolveLabel(page, a.click, timeoutMs)).click();
    else if ("fill" in a) await page.getByLabel(a.fill).first().fill(env[a.valueFrom] ?? "");
    else if ("waitForPath" in a) await expect.poll(() => landedOn(new URL(page.url()).pathname, a.waitForPath, a.leave), { timeout: timeoutMs, message: `${role} should leave ${a.leave ?? "the sign-in page"} and land on ${a.waitForPath}` }).toBe(true);
    else if ("waitForText" in a) await resolveLabel(page, a.waitForText, timeoutMs).catch(() => { throw new Error(`role walk: ${role} should be signed in and see "${a.waitForText}"`); });
  }
}

/** 1.3.0: runs the plain-data hook actions of one step (walk.hooks, turned into actions by hookActions in role-walk-core.mjs). */
export async function runHookActions(page: Page, actions: HookAction[], walk: RoleWalk, env: Record<string, string | undefined>, timeoutMs = 8000): Promise<void> {
  for (const a of actions) {
    if ("fail" in a) throw new Error(`role walk: ${a.fail}`);
    if ("signOut" in a) { await page.context().clearCookies(); await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* opaque origin */ } }).catch(() => {}); }
    else if ("goto" in a) await gotoRoute(page, a.goto);
    else if ("select" in a) await page.getByLabel(a.select).first().selectOption(a.value);
    else if ("choose" in a) await page.getByLabel(a.choose).first().selectOption({ label: a.value }).catch(async () => page.getByLabel(a.choose).first().selectOption(a.value));
    else if ("fill" in a && "valueFrom" in a) await page.getByLabel(a.fill).first().fill(env[a.valueFrom] ?? "");
    else if ("fill" in a) await page.getByLabel(a.fill).first().fill(a.value);
    else if ("clickIfPresent" in a) { const l = await resolveLabel(page, a.clickIfPresent, 1500).catch(() => null); if (l) await l.click(); }
    else if ("click" in a) await (await resolveLabel(page, a.click, timeoutMs)).click();
    else if ("waitForPath" in a) await expect.poll(() => landedOn(new URL(page.url()).pathname, a.waitForPath, a.leave), { timeout: timeoutMs }).toBe(true);
    else if ("waitForText" in a) await resolveLabel(page, a.waitForText, timeoutMs);
  }
}

/** Register one test per task of every role (per profile when `profiles` is set), titled "G-01 <title> (<role>)" inside "role walk @role-walk". */
export function registerRoleWalkTests(s: RoleWalkSettings): void {
  const test = s.test ?? baseTest;
  const walk: RoleWalk = typeof s.walk === "string" ? JSON.parse(fs.readFileSync(s.walk, "utf8")) : s.walk;
  const problems = checkRoleWalk(walk);
  if (problems.length) throw new Error(`role walk "${(walk as RoleWalk)?.walk ?? "?"}" is not valid:\n- ${problems.join("\n- ")}`);
  const { tasks, roleOf } = walkTasks(walk);
  const env = s.env ?? process.env;
  const custom = walk.signIn?.method === "custom";
  if (custom && !s.signInAs) throw new Error('role walk: signIn.method "custom" needs a signInAs(page, role, task) setting');
  const { walk: _w, summaryFile, signInAs, afterSignIn, env: _e, ...guide } = s;
  // 1.3.0: walk.hooks (plain data) become before/act hooks and expect overrides; your own code hooks for the same step run after them
  const h = hookActions(walk, env);
  const join = (data: Record<string, HookAction[]>, code?: GuideRunnerSettings["before"]) => {
    const out: NonNullable<GuideRunnerSettings["before"]> = { ...(code ?? {}) };
    for (const [key, actions] of Object.entries(data)) {
      const own = code?.[key];
      out[key] = async (page, step, task) => { await runHookActions(page, actions, walk, env, s.timeoutMs); if (own) await own(page, step, task); };
    }
    return out;
  };

  registerGuideTests({
    ...guide,
    before: join(h.before, guide.before),
    act: join(h.act, guide.act),
    expectOverrides: { ...h.expectOverrides, ...(guide.expectOverrides ?? {}) },
    tasks,
    describeTitle: "role walk @role-walk",
    taskSetup: async (page, task) => {
      const role = roleOf[task.id];
      if (signInAs) await signInAs(page, role, task); else await runSignIn(page, walk, role, env, s.timeoutMs);
      if (task.route) await page.goto(task.route);            // signing in may leave the page on the landing screen
      if (afterSignIn) await afterSignIn(page, role, task);
    },
  });

  if (summaryFile && s.resultsFile) {
    const resultsFile = s.resultsFile;
    test.afterAll(() => {
      let rows = [];
      try { rows = JSON.parse(fs.readFileSync(resultsFile, "utf8")); } catch { /* nothing ran */ }
      const summary = summariseWalk(rows, roleOf);
      fs.mkdirSync(path.dirname(summaryFile), { recursive: true });
      const base = summaryFile.replace(/\.(json|md)$/, "");
      fs.writeFileSync(`${base}.json`, JSON.stringify({ walk: walk.walk, ...summary }, null, 1) + "\n");
      fs.writeFileSync(`${base}.md`, walkSummaryMarkdown(summary, `Role walk: ${walk.walk}`));
    });
  }
}
