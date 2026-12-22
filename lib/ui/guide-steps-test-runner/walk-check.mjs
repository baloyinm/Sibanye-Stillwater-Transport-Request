#!/usr/bin/env node
// Role walk check and summary, no packages and no browser (ui/guide-steps-test-runner 1.3.0). Run it in CI before the browser walk.
//
//   node walk-check.mjs <role-walk.json>                         check the walk, print the plan (roles, sign-in, tasks, screenshots)
//   node walk-check.mjs --from-pack <guide-tasks.json> <guide-roles.json> [--cards cards.json] [--out role-walk.json]
//                                                                build a walk from a user-guide pack's output (rules/user-guide-template)
//   node walk-check.mjs --from-map <guide-tasks.json> <role-map.json> [--out role-walk.json]
//                                                                1.3.0: build a walk from a role map file (task -> role, cards, expectOverrides, hooks)
//   node walk-check.mjs --plan <role-walk.json> [--profiles showcase|<profiles.json>] [--expect-shots a.png,b.png] [--jobs out.json]
//                                                                1.3.0: every screenshot job and a preflight; exit 3 NOT RUN when Playwright or a
//                                                                browser is missing here (nothing is installed), 1 on a problem, 0 ready
//   node walk-check.mjs --demo-set <demo-set.json> [--out DIR] [--runner <path of role-walk.ts>] [--only a,b]
//                                                                1.6.0: one walk job folder per demo of a set (role-walk.json, walk.spec.ts,
//                                                                playwright.config.ts); a walk given as a file name is read beside the set file;
//                                                                exit 1 on a problem in the set, 3 NOT RUN when Playwright or a browser is
//                                                                missing here (the folders are still written), 0 ready
//   node walk-check.mjs --summary <results.json> <role-walk.json> [--markdown out.md]
//                                                                per-role pass/fail from the runner's results file; exit 1 unless every role passed
// Exit 1 on any problem. Prints variable names, never their values.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRoleWalk, demoJobFiles, demoSetJobs, shotPlan, signInPlan, summariseWalk, walkFromPack, walkFromRoleMap, walkSummaryMarkdown, walkTasks } from "./role-walk-core.mjs";

const SHOWCASE = ["desktop-light", "desktop-dark", "phone-light", "phone-dark"].map((name) => ({ name }));
/** Is Playwright's test runner installed (from the folder this is run in), and does it have a browser? Nothing is installed or downloaded. */
function haveHere() {
  try {
    const req = createRequire(join(process.cwd(), "noop.js"));
    req.resolve("@playwright/test");
    let browser = false;
    try { const pw = req("playwright-core"); browser = existsSync(pw.chromium.executablePath()); } catch { browser = Boolean(process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)); }
    return { playwright: true, browser };
  } catch { return { playwright: false, browser: false }; }
}

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const json = (f) => JSON.parse(readFileSync(f, "utf8"));

function printPlan(walk) {
  const { tasks, roleOf } = walkTasks(walk);
  console.log(`Role walk "${walk.walk}": ${walk.roles.length} role(s), ${tasks.length} task(s), sign-in ${walk.signIn?.method ?? "none"}, screenshots ${walk.shotLayout ?? "flat"}`);
  for (const r of walk.roles) {
    const plan = signInPlan(walk, r.role, Object.fromEntries([r.emailEnv, r.passwordEnv].filter(Boolean).map((k) => [k, "set"])));
    const how = plan.ok ? plan.actions.map((a) => Object.entries(a).map(([k, v]) => (k === "valueFrom" ? `from $${v}` : `${k} ${v}`)).join(" ")).join(" > ") || "no sign-in" : plan.problem;
    const mine = tasks.filter((t) => roleOf[t.id] === r.role);
    const shots = mine.flatMap((t) => t.steps.map((s) => s.shot).filter(Boolean));
    console.log(`  ${r.role}: ${how}`);
    console.log(`    ${mine.map((t) => `${t.id}${t.inDemo ? "" : " (skip: not in product)"}`).join(", ")}; ${shots.length} screenshot(s)`);
  }
}

if (args[0] === "--from-pack") {
  const [tasksFile, rolesFile] = [args[1], args[2]];
  const cards = opt("--cards") ? json(opt("--cards")) : undefined;
  const { walk, unassigned } = walkFromPack(json(tasksFile), json(rolesFile), { cards, name: opt("--name") });
  const problems = checkRoleWalk(walk).concat(unassigned.map((id) => `${id}: no role in ${rolesFile}`));
  if (opt("--out")) writeFileSync(opt("--out"), JSON.stringify(walk, null, 1) + "\n");
  printPlan(walk);
  for (const p of problems) console.log(`PROBLEM ${p}`);
  process.exit(problems.length ? 1 : 0);
} else if (args[0] === "--from-map") {
  const { walk, problems } = walkFromRoleMap(json(args[1]), json(args[2]), { name: opt("--name") });
  if (walk && opt("--out")) writeFileSync(opt("--out"), JSON.stringify(walk, null, 1) + "\n");
  if (walk) printPlan(walk);
  for (const p of problems) console.log(`PROBLEM ${p}`);
  process.exit(problems.length ? 1 : 0);
} else if (args[0] === "--demo-set" && args[1]) {
  const setFile = resolve(args[1]), set = JSON.parse(readFileSync(setFile, "utf8"));
  for (const d of set.demos ?? []) if (typeof d?.walk === "string") d.walk = JSON.parse(readFileSync(isAbsolute(d.walk) ? d.walk : join(dirname(setFile), d.walk), "utf8"));
  const out = resolve(opt("--out") ?? "walk-jobs");
  const runner = resolve(opt("--runner") ?? join(dirname(fileURLToPath(import.meta.url)), "role-walk.ts"));
  const plan = demoSetJobs(set, { only: opt("--only")?.split(",").map((x) => x.trim()).filter(Boolean) ?? null });
  for (const p of plan.problems) console.log(`PROBLEM ${p}`);
  if (plan.problems.length) process.exit(1);
  if (!existsSync(runner)) { console.log(`PROBLEM runner not found: ${runner} (pass --runner <path of role-walk.ts>)`); process.exit(1); }
  for (const j of plan.jobs) {
    const dir = join(out, j.slug); mkdirSync(dir, { recursive: true });
    for (const [f, text] of Object.entries(demoJobFiles(j, { runner, profiles: set.profiles ?? [] }))) writeFileSync(join(dir, f), text);
    console.log(`walk    ${j.slug.padEnd(22)} ${j.origin} (${j.walk.roles.length} role(s), ${j.shots} screenshot(s))`);
  }
  for (const s2 of plan.skipped) console.log(`skip    ${s2.slug.padEnd(22)} ${s2.why}`);
  console.log(`${plan.jobs.length} walk job(s) written to ${out}; run each with: npx playwright test -c playwright.config.ts (from its folder)`);
  const have = haveHere(), notRun = [!have.playwright && "@playwright/test is not installed", have.playwright && !have.browser && "no browser for Playwright here"].filter(Boolean);
  if (notRun.length) { console.log(`NOT RUN here: ${notRun.join("; ")}. The jobs are ready for a machine that has them.`); process.exit(3); }
} else if (args[0] === "--plan") {
  const walk = json(args[1]);
  const pf = opt("--profiles");
  const profiles = !pf ? [] : pf === "showcase" ? SHOWCASE : json(pf);
  const plan = shotPlan(walk, { profiles, expectedShots: opt("--expect-shots")?.split(",").filter(Boolean), have: haveHere() });
  console.log(`Shot plan "${walk.walk}": ${plan.jobs.length} screenshot job(s)${profiles.length ? ` over ${profiles.length} profile(s)` : ""}`);
  for (const j of plan.jobs) console.log(`  ${j.task}/${j.step} ${j.actingRole !== j.role ? `${j.actingRole} (task of ${j.role})` : j.role}: ${j.file}`);
  if (opt("--jobs")) writeFileSync(opt("--jobs"), JSON.stringify(plan.jobs, null, 1) + "\n");
  for (const p of plan.problems) console.log(`PROBLEM ${p}`);
  if (plan.problems.length) process.exit(1);
  if (plan.notRun.length) { console.log(`NOT RUN here: ${plan.notRun.join("; ")}. The plan is ready for a machine that has them.`); process.exit(3); }
  console.log("plan OK: ready to run");
} else if (args[0] === "--summary") {
  const rows = json(args[1]), walk = json(args[2]);
  const summary = summariseWalk(rows, walkTasks(walk).roleOf);
  const md = walkSummaryMarkdown(summary, `Role walk: ${walk.walk}`);
  if (opt("--markdown")) writeFileSync(opt("--markdown"), md);
  process.stdout.write(md);
  process.exit(summary.ok ? 0 : 1);
} else if (args[0] && !args[0].startsWith("--")) {
  const walk = json(args[0]);
  const problems = checkRoleWalk(walk);
  if (!problems.length) printPlan(walk);
  for (const p of problems) console.log(`PROBLEM ${p}`);
  if (!problems.length) console.log("walk OK");
  process.exit(problems.length ? 1 : 0);
} else {
  console.log("usage: node walk-check.mjs <role-walk.json> | --from-map <guide-tasks.json> <role-map.json> [--out f] | --plan <role-walk.json> [--profiles showcase|f] [--expect-shots a,b] [--jobs f] | --from-pack <guide-tasks.json> <guide-roles.json> [--cards f] [--out f] | --demo-set <demo-set.json> [--out d] [--runner f] [--only a,b] | --summary <results.json> <role-walk.json> [--markdown f]");
  process.exit(2);
}
