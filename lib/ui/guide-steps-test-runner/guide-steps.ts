// ui/guide-steps-test-runner 1.4.0: one Playwright test per task of a guide-tasks JSON (rules/user-guide-template shape).
// Copy this file into your tests folder, or import it from a shared lib/ folder (1.4.0). Needs @playwright/test in the project.
// Nothing here is specific to one product.
import type { Locator, Page } from "@playwright/test";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/** 1.4.0: @playwright/test is loaded from the PROJECT (the folder Playwright runs in, or GUIDE_PLAYWRIGHT_FROM), not from where this
 *  file sits. So the runner files can stay in a shared lib/ folder outside the tests folder: a plain import there would look for
 *  node_modules beside lib/ and fail. The spec and the runner then share one copy of Playwright, as Playwright requires. */
export function loadPlaywright(from: string = process.env.GUIDE_PLAYWRIGHT_FROM ?? process.cwd()): typeof import("@playwright/test") {
  try { return createRequire(path.join(path.resolve(from), "package.json"))("@playwright/test"); }
  catch (e) { throw new Error(`guide-steps: @playwright/test was not found from ${from}; run Playwright from the project folder or set GUIDE_PLAYWRIGHT_FROM (${(e as Error).message.split("\n")[0]})`); }
}
const playwright = loadPlaywright();
const baseTest = playwright.test;
const expect = playwright.expect;
export { playwright };

export type GuideStep = { n: number; action: string; label: string | null; expect: string; shot: string | null };
export type GuideTask = { id: string; title: string; route: string | null; inDemo: boolean; steps: GuideStep[] };
export type GuideRow = { id: string; status: "pass" | "skip" | "fail"; evidence: string; note: string; profile?: string };

/** A capture profile (1.1.0): the size, pixel density and colour scheme one run of every task is captured at. */
export type GuideProfile = {
  name: string;                       // used in the screenshot name: G-01-1-desktop-light.png
  viewport: { width: number; height: number };
  deviceScaleFactor: number;          // 2 = a 1440x900 page is saved as 2880x1800 pixels
  colorScheme: "light" | "dark";
  isMobile?: boolean; hasTouch?: boolean;
  /** 1.4.0: the browser's user agent for this profile (for phone checks that read the user agent, not only the size). */
  userAgent?: string;
  /** 1.4.0: "reduce" for steady stills and to prove the reduced-motion path; default: the browser's own ("no-preference"). */
  reducedMotion?: "reduce" | "no-preference";
};

/** 1.4.0: a phone user agent to put in a profile's userAgent when the app looks at it. Not set on SHOWCASE_PROFILES, so old runs stay the same. */
export const PHONE_USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

/** The browser context options for one profile (used by the in-spec matrix and by profileProjects). */
export function profileContextOptions(p: GuideProfile): Record<string, unknown> {
  return { viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, colorScheme: p.colorScheme, isMobile: !!p.isMobile, hasTouch: !!p.hasTouch,
    ...(p.userAgent ? { userAgent: p.userAgent } : {}), ...(p.reducedMotion ? { reducedMotion: p.reducedMotion } : {}) };
}

/** The showcase standard: 1440x900 at 2x and 390x844 at 3x, each in light and dark (masters 2880x1800 and 1170x2532). */
export const SHOWCASE_PROFILES: GuideProfile[] = [
  { name: "desktop-light", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: "light" },
  { name: "desktop-dark", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark" },
  { name: "phone-light", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: "light", isMobile: true, hasTouch: true },
  { name: "phone-dark", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: "dark", isMobile: true, hasTouch: true },
];

/** Playwright `projects` for playwright.config.ts: one project per profile, so one `npx playwright test` run captures them all.
 *  `projects: profileProjects()`; each project carries the profile in `metadata.guideProfile`, which the runner reads. */
export function profileProjects(profiles: GuideProfile[] = SHOWCASE_PROFILES, common: Record<string, unknown> = {}) {
  return profiles.map((p) => ({
    name: p.name,
    metadata: { guideProfile: p },
    use: { ...common, ...profileContextOptions(p) },
  }));
}

/** "G-01-1.png" + "desktop-light" -> "G-01-1-desktop-light.png" */
export function shotName(shot: string, profile?: GuideProfile | null): string {
  if (!profile) return shot;
  const i = shot.lastIndexOf(".");
  return i > 0 ? `${shot.slice(0, i)}-${profile.name}${shot.slice(i)}` : `${shot}-${profile.name}`;
}

export type ShotRow = { shot: string; file: string; dir?: string; profile: string; cssWidth: number; cssHeight: number; deviceScaleFactor: number; pixelWidth: number; pixelHeight: number };

type StepHook = (page: Page, step: GuideStep, task: GuideTask) => Promise<void>;

export type GuideRunnerSettings = {
  /** The tasks, or the path of the guide-tasks JSON file. */
  tasks: GuideTask[] | string;
  /** Folder that receives one screenshot per step that has a `shot`. Created if missing. */
  screenshotDir: string;
  /** Optional: write one JSON object per task (id, status, evidence, note) to this file, merged by id after each test. */
  resultsFile?: string;
  /** Steps whose action contains one of these words are clicked; all other steps only check that the label is on screen. */
  clickPattern?: RegExp;
  /** Keyed "G-05/1": true to click that step, false to only look at it, whatever its wording says. */
  click?: Record<string, boolean>;
  /** Share of the distinctive words of "what you should see" that must be on the screen (quoted text must always match). */
  minWordMatch?: number;
  /** How long to wait for a label or text to appear. */
  timeoutMs?: number;
  fullPageShots?: boolean;
  /** 1.1.0: capture profiles. With this set, every task runs once per profile in its own browser context (size, pixel density, colour scheme),
   *  each screenshot gets the profile name as a suffix, and no config change is needed. Alternative: `projects: profileProjects()` in playwright.config.ts (the runner then reads the profile from the project). Default: none (one run, names unchanged). */
  profiles?: GuideProfile[];
  /** 1.4.0: where screenshots taken at a profile go (the retina and dark masters), so ui/showcase-asset-prep reads them from a known
   *  folder. Default: screenshotDir. Shots taken without a profile always go to screenshotDir. The shotsFile rows carry the folder as `dir`. */
  profileShotDir?: string;
  /** 1.4.0: "reduce" turns on prefers-reduced-motion for every task; or a map by task id ({ "G-04": "reduce" }) for some tasks only.
   *  A profile's own reducedMotion wins over this for that profile. Default: the browser's own. */
  reducedMotion?: "reduce" | "no-preference" | Record<string, "reduce" | "no-preference">;
  /** 1.1.0: extra Playwright screenshot options, for example { animations: "disabled", caret: "hide" } for steady stills. */
  shotOptions?: Record<string, unknown>;
  /** 1.1.0: write one JSON row per saved screenshot (file, profile, css size, pixel size) to this file, for the asset-prep step (ui/showcase-asset-prep). */
  shotsFile?: string;
  /** Runs right after the task's route is opened (sign in, seed storage, choose viewport). */
  taskSetup?: (page: Page, task: GuideTask) => Promise<void>;
  /** Keyed "G-05/3" (task/step number): runs before the step's label is looked for (go offline, move to the right screen). */
  before?: Record<string, StepHook>;
  /** Keyed "G-05/3": runs after the label is found and does the step's action (fill the form, rate the item) instead of the automatic click. */
  act?: Record<string, StepHook>;
  /** Keyed "G-05/3": text that must be on screen instead of the automatic check of the step's "expect"; start an entry with ! for text that must be absent. */
  expectOverrides?: Record<string, string[]>;
  /** Keyed "G-13/2": extra checks run after the text check, on the page the step ended on (the new tab when the step opened one). */
  check?: Record<string, (page: Page, step: GuideStep, task: GuideTask) => Promise<void>>;
  /** Pass your own `test` when you extend Playwright's. */
  test?: typeof baseTest;
  /** 1.2.0: title of the describe block (default "user guide"). The role walk uses "role walk @role-walk" so CI can pick it with --grep. */
  describeTitle?: string;
};

const STOP = new Set("the and for with are was were that this from your you into then than they them their there here have has had not but all any can will shall should would could one two its his her our out off per via also only some more most each both being been what when where which while who how why about after before over under again once".split(" "));

/** Find the element a label points at. Plain text is tried as button, link, field label, then any text; exact before partial. */
export async function resolveLabel(page: Page, label: string, timeoutMs = 8000): Promise<Locator> {
  if (label.startsWith("testid:")) { const l = page.getByTestId(label.slice(7).trim()).first(); await l.waitFor({ state: "attached", timeout: timeoutMs }); return l; }
  if (label.startsWith("alt:")) { const l = page.getByAltText(label.slice(4).trim(), { exact: true }).first(); await l.waitFor({ state: "attached", timeout: timeoutMs }); return l; }
  const make = (exact: boolean): Locator[] => [
    page.getByRole("button", { name: label, exact }), page.getByRole("link", { name: label, exact }),
    page.getByLabel(label, { exact }), page.getByText(label, { exact }),
  ];
  const end = Date.now() + timeoutMs;
  do {
    for (const exact of [true, false]) for (const loc of make(exact)) {
      const seen = loc.filter({ visible: true });
      if ((await seen.count()) > 0) return seen.first();
    }
    await page.waitForTimeout(150);
  } while (Date.now() < end);
  throw new Error(`Guide label not found on screen: "${label}"`);
}

const squash = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").replace(/\b(r|\$) (\d)/g, "$1$2").trim(); // "R 9 000" and "R9 000" read the same

/** Everything a person can read on the page: visible text, alt/aria-label/title/placeholder and field values. */
export async function screenText(page: Page): Promise<string> {
  return squash(await page.evaluate(() => {
    const parts: string[] = [document.body.innerText];
    document.querySelectorAll("[alt],[aria-label],[title],[placeholder]").forEach((e) => {
      for (const a of ["alt", "aria-label", "title", "placeholder"]) { const v = e.getAttribute(a); if (v) parts.push(v); }
    });
    document.querySelectorAll("input,textarea,select").forEach((e) => parts.push((e as HTMLInputElement).value ?? ""));
    return parts.join(" \n ");
  }));
}

/** Phrases in quotes ('like this' or "like this") must be on screen exactly; the rest is matched by distinctive words. */
export function splitExpect(expectText: string): { quoted: string[]; words: string[] } {
  const quoted: string[] = [];
  const rest = expectText.replace(/(^|[\s(])(?:'([^']{2,}?)'|"([^"]{2,}?)"|“([^”]{2,}?)”)(?=$|[\s.,;:)])/g,
    (_m, pre, a, b, c) => { quoted.push(a ?? b ?? c); return pre + " "; });
  const words = (squash(rest).match(/[\p{L}\p{N}][\p{L}\p{N}%.\-]*/gu) ?? [])
    .map((w) => w.replace(/[.\-]+$/, "")).filter((w) => w.length >= 3 && !STOP.has(w));
  return { quoted, words: [...new Set(words)] };
}

export function checkExpect(text: string, expectText: string, minWordMatch: number, override?: string[]): { ok: boolean; why: string } {
  if (override) {
    // "!text" means the text must NOT be on screen (for "no warning", "hidden again").
    const bad = override.filter((o) => (o.startsWith("!") ? text.includes(squash(o.slice(1))) : !text.includes(squash(o))));
    return { ok: bad.length === 0, why: bad.length ? bad.map((m) => (m.startsWith("!") ? `"${m.slice(1)}" is still on screen` : `"${m}" is missing`)).join(", ") : "override text found" };
  }
  const { quoted, words } = splitExpect(expectText);
  const missQ = quoted.filter((q) => !text.includes(squash(q)));
  if (missQ.length) return { ok: false, why: `quoted text not on screen: ${missQ.map((m) => `"${m}"`).join(", ")}` };
  if (!words.length) return { ok: quoted.length > 0, why: quoted.length ? "quoted text found" : "nothing to check" };
  const stem = (w: string) => (w.length > 4 ? w.replace(/(es|s)$/, "") : w);
  const missing = words.filter((w) => !text.includes(stem(w)));
  const ratio = (words.length - missing.length) / words.length;
  return { ok: ratio >= minWordMatch, why: `${words.length - missing.length}/${words.length} words found${missing.length ? `; missing: ${missing.join(", ")}` : ""}` };
}

/** Register one test per guide task (per profile when `profiles` is set). Call once at the top level of a spec file. */
export function registerGuideTests(s: GuideRunnerSettings): void {
  const test = s.test ?? baseTest;
  const tasks: GuideTask[] = typeof s.tasks === "string" ? JSON.parse(fs.readFileSync(s.tasks, "utf8")) : s.tasks;
  const clickPattern = s.clickPattern ?? /\b(click|tap|press|choose|select|pick|switch on)\b/i;
  const minWordMatch = s.minWordMatch ?? 0.6;
  const timeoutMs = s.timeoutMs ?? 8000;
  const rows: GuideRow[] = [];
  fs.mkdirSync(s.screenshotDir, { recursive: true });
  if (s.profileShotDir) fs.mkdirSync(s.profileShotDir, { recursive: true });
  const motionFor = (task: GuideTask, profile: GuideProfile | null) =>
    profile?.reducedMotion ?? (typeof s.reducedMotion === "string" ? s.reducedMotion : s.reducedMotion?.[task.id]);
  const sameRow = (r: GuideRow, id: string, profile?: string) => r.id === id && (r.profile ?? "") === (profile ?? "");
  const mergeJson = <T,>(file: string, add: T, same: (x: T) => boolean, order?: (a: T, b: T) => number) => {
    let all: T[] = [];
    try { all = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* first write */ }
    all = all.filter((r) => !same(r)).concat(add);
    if (order) all.sort(order);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "[\n" + all.map((r) => "  " + JSON.stringify(r)).join(",\n") + "\n]\n");
  };

  /** One task on one page, optionally at one profile. Returns nothing; throws on the first failing step. */
  async function runTask(page: Page, task: GuideTask, profile: GuideProfile | null, label: string): Promise<void> {
    if (!task.inDemo || task.route === null) {
      rows.push({ id: task.id, status: "skip", evidence: "", note: "marked not yet in the product (inDemo false)", ...(profile ? { profile: profile.name } : {}) });
      test.skip(true, "not yet in the product");
    }
    let checked = 0, shots = 0, infoOnly = 0, clicks = 0, acted = 0, extra = 0;
    const tag = profile ? { profile: profile.name } : {};
    try {
      const motion = motionFor(task, profile);
      if (motion) await page.emulateMedia({ reducedMotion: motion });
      await page.goto(task.route!);
      if (s.taskSetup) await s.taskSetup(page, task);
      for (const step of task.steps) {
        const key = `${task.id}/${step.n}`;
        const at = `${key} "${step.action}"${label}`;
        let current = page;
        await s.before?.[key]?.(page, step, task);
        if (step.label === null) { infoOnly++; await s.act?.[key]?.(page, step, task); }
        else {
          const target = await resolveLabel(page, step.label, timeoutMs).catch((e: Error) => { throw new Error(`${at}: ${e.message}`); });
          if (s.act?.[key]) { await s.act[key](page, step, task); acted++; }
          else if (s.click?.[key] ?? clickPattern.test(step.action)) {
            await target.scrollIntoViewIfNeeded();
            const popup = page.waitForEvent("popup", { timeout: 1500 }).catch(() => null);
            await target.click();
            clicks++;
            const p = await popup;
            if (p) { await p.waitForLoadState("domcontentloaded"); current = p; }
          }
        }
        if (step.label !== null) {
          const override = s.expectOverrides?.[key];
          let res = { ok: false, why: "" };
          const end = Date.now() + timeoutMs;
          do { res = checkExpect(await screenText(current), step.expect, minWordMatch, override); if (res.ok) break; await current.waitForTimeout(200); } while (Date.now() < end);
          if (!res.ok) throw new Error(`${at}: the screen does not match "${step.expect}" (${res.why})`);
          checked++;
        }
        if (s.check?.[key]) { await s.check[key](current, step, task); extra++; }
        if (step.shot) {
          const name = shotName(step.shot, profile);
          const dir = profile && s.profileShotDir ? s.profileShotDir : s.screenshotDir;
          const file = path.join(dir, name);
          const opts: Record<string, unknown> = { path: file, fullPage: s.fullPageShots ?? false, ...(name.toLowerCase().endsWith(".png") ? { type: "png" } : {}), ...(s.shotOptions ?? {}) };
          await current.screenshot(opts);
          shots++;
          if (s.shotsFile) {
            const vp = current.viewportSize() ?? { width: 0, height: 0 };
            const dpr = profile?.deviceScaleFactor ?? (await current.evaluate(() => window.devicePixelRatio));
            const head = fs.readFileSync(file).subarray(16, 24); // the real size, read from the PNG header (Chromium can floor 844x3 to 2531)
            const px = name.toLowerCase().endsWith(".png") ? { w: head.readUInt32BE(0), h: head.readUInt32BE(4) } : { w: Math.round(vp.width * dpr), h: Math.round(vp.height * dpr) };
            const row: ShotRow = { shot: step.shot, file: name, ...(dir !== s.screenshotDir ? { dir } : {}), profile: profile?.name ?? "", cssWidth: vp.width, cssHeight: vp.height, deviceScaleFactor: dpr, pixelWidth: px.w, pixelHeight: px.h };
            mergeJson<ShotRow>(s.shotsFile, row, (r) => r.file === name && (r.dir ?? "") === (row.dir ?? ""));
          }
        }
        if (current !== page) await current.close();
      }
    } catch (e) {
      rows.push({ id: task.id, status: "fail", evidence: `${checked} of ${task.steps.length} steps checked before the failure`, note: (e as Error).message.split("\n")[0].slice(0, 300), ...tag });
      throw e;
    }
    rows.push({ id: task.id, status: "pass", evidence: `${task.steps.length} steps: ${checked} labels found, expected text checked, ${clicks} clicked, ${acted} done by hooks, ${extra} extra checks, ${shots} screenshots saved${infoOnly ? `, ${infoOnly} information-only (no label)` : ""}`, note: "", ...tag });
    expect(checked + infoOnly).toBe(task.steps.length);
  }

  test.describe(s.describeTitle ?? "user guide", () => {
    // Playwright may restart the worker after a failure, so each result is merged into the file as soon as its test ends.
    test.afterEach(({}, info) => {
      if (!s.resultsFile) return;
      const id = info.title.split(" ")[0];
      const m = info.title.match(/ \[([^\]]+)\]$/);
      const profile = m ? m[1] : (info.project.metadata?.guideProfile as GuideProfile | undefined)?.name;
      const row = rows.find((r) => sameRow(r, id, profile));
      if (!row) return;
      mergeJson<GuideRow>(s.resultsFile, row, (r) => sameRow(r, id, profile), (a, b) => tasks.findIndex((t) => t.id === a.id) - tasks.findIndex((t) => t.id === b.id));
    });

    for (const task of tasks) {
      if (s.profiles?.length) {
        for (const profile of s.profiles) {
          test(`${task.id} ${task.title} [${profile.name}]`, async ({ browser, baseURL }) => {
            const context = await browser.newContext({ baseURL: baseURL ?? undefined, ...profileContextOptions(profile) });
            try { await runTask(await context.newPage(), task, profile, ` [${profile.name}]`); } finally { await context.close(); }
          });
        }
      } else {
        test(`${task.id} ${task.title}`, async ({ page }, info) => {
          const profile = (info.project.metadata?.guideProfile as GuideProfile | undefined) ?? null; // set by profileProjects()
          await runTask(page, task, profile, profile ? ` [${profile.name}]` : "");
        });
      }
    }
  });
}
