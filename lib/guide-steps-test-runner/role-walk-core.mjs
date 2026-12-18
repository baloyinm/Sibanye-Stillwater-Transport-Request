// ui/guide-steps-test-runner 1.3.0, role-walk mode: the plain-JavaScript core (no packages, no browser).
// A role walk is one JSON file per app: for each role, how to sign in as that role and the tasks (guide steps with screenshots)
// that person does. This file checks the walk, turns it into guide tasks plus a task -> role map, plans the sign-in for a role,
// builds a walk from a user-guide pack's own output, and sums up results per role. role-walk.ts runs it in Playwright.
// Nothing here knows an app, a person or a password: sign-in values are read from environment variables the walk only NAMES.

const TASK_ID = /^[A-Z]{1,3}-[0-9]{2,}$/;           // G-01, R-12, W-101
const SHOT = /^[A-Za-z0-9][A-Za-z0-9._-]*\.png$/;    // a plain file name, no folders
const ROLE = /^[a-z][a-z0-9-]{0,39}$/;              // hyphens, like rules/user-guide-template role ids
const ENV_NAME = /^[A-Z][A-Z0-9_]{1,63}$/;
const SECRETISH = /pass(word)?|secret|token|api[-_]?key|bearer/i;
const METHODS = ["demo-card", "form", "none", "custom"];

/** Problems in plain words (empty = the walk is fine). Never echoes a value that looks like a secret. */
export function checkRoleWalk(walk) {
  const p = [];
  if (!walk || typeof walk !== "object" || Array.isArray(walk)) return ["the walk must be a JSON object"];
  if (typeof walk.walk !== "string" || !walk.walk.trim()) p.push("walk: give the walk a short name");
  const si = walk.signIn ?? { method: "none" };
  if (!METHODS.includes(si.method)) p.push(`signIn.method must be one of ${METHODS.join(", ")}`);
  if (si.route !== undefined && !(typeof si.route === "string" && si.route.startsWith("/"))) p.push("signIn.route must be a path starting with /");
  if (si.method === "form") for (const k of ["emailLabel", "passwordLabel", "submitLabel"]) if (typeof si[k] !== "string" || !si[k]) p.push(`signIn.${k} is required for the form method`);
  if (walk.shotLayout !== undefined && !["flat", "by-role"].includes(walk.shotLayout)) p.push('shotLayout must be "flat" (pack slots) or "by-role"');
  // a password-like value written straight into the walk is refused, whichever field holds it
  const scan = (o, at) => {
    if (o && typeof o === "object") { for (const [k, v] of Object.entries(o)) scan(v, `${at}.${k}`); return; }
    const key = at.split(".").pop() ?? "";
    if (typeof o === "string" && SECRETISH.test(key) && !/Env$|Label$/.test(key)) p.push(`${at.replace(/^\./, "")}: a password or key never goes in the walk; name an environment variable (…Env) instead`);
  };
  scan(walk, "");
  if (walk.hooks !== undefined) checkHooks(walk, p);
  if (!Array.isArray(walk.roles) || !walk.roles.length) { p.push("roles: list at least one role"); return p; }
  const roles = new Set(), ids = new Set(), shots = new Set();
  for (const [i, r] of walk.roles.entries()) {
    const at = `roles[${i}]`;
    if (typeof r?.role !== "string" || !ROLE.test(r.role)) { p.push(`${at}.role must be a short id (lower case, hyphens)`); continue; }
    if (roles.has(r.role)) p.push(`${at}: role ${r.role} is listed twice`);
    roles.add(r.role);
    for (const k of ["emailEnv", "passwordEnv"]) if (r[k] !== undefined && !(typeof r[k] === "string" && ENV_NAME.test(r[k]))) p.push(`${at}.${k} must be an environment variable NAME (upper case), not a value`);
    if (si.method === "demo-card" && !(typeof r.card === "string" && r.card.trim())) p.push(`${at} (${r.role}): demo-card sign-in needs "card", the text on that person's demo card`);
    if (si.method === "form" && (!r.emailEnv || !r.passwordEnv)) p.push(`${at} (${r.role}): form sign-in needs emailEnv and passwordEnv`);
    if (r.landsOn !== undefined && !(typeof r.landsOn === "string" && r.landsOn.startsWith("/"))) p.push(`${at}.landsOn must be a path starting with /`);
    if (!Array.isArray(r.tasks) || !r.tasks.length) { p.push(`${at} (${r.role}): give every role at least one task (every role gets real work)`); continue; }
    for (const [j, t] of r.tasks.entries()) {
      const tat = `${at}.tasks[${j}]`;
      if (typeof t?.id !== "string" || !TASK_ID.test(t.id)) { p.push(`${tat}.id must look like G-01 or R-01`); continue; }
      if (ids.has(t.id)) p.push(`${tat}: task id ${t.id} is used twice in the walk`);
      ids.add(t.id);
      if (typeof t.title !== "string" || !t.title.trim()) p.push(`${t.id}: title is missing`);
      if (t.route !== null && !(typeof t.route === "string" && t.route.startsWith("/"))) p.push(`${t.id}: route must be a path starting with / (or null when not in the product yet)`);
      if (typeof t.inDemo !== "boolean") p.push(`${t.id}: inDemo must be true or false`);
      if (!Array.isArray(t.steps) || !t.steps.length) { p.push(`${t.id}: no steps`); continue; }
      t.steps.forEach((s, k) => {
        if (s?.n !== k + 1) p.push(`${t.id}: steps must be numbered 1, 2, 3 in order (step ${k + 1} says ${s?.n})`);
        if (typeof s?.action !== "string" || !s.action.trim()) p.push(`${t.id}/${k + 1}: action is missing`);
        if (!(s?.label === null || (typeof s?.label === "string" && s.label.trim()))) p.push(`${t.id}/${k + 1}: label must be text, testid:..., alt:... or null`);
        if (typeof s?.expect !== "string" || !s.expect.trim()) p.push(`${t.id}/${k + 1}: expect (what you should see) is missing`);
        if (s?.shot !== null && s?.shot !== undefined) {
          if (typeof s.shot !== "string" || !SHOT.test(s.shot)) p.push(`${t.id}/${k + 1}: shot must be a plain .png file name`);
          else { const name = shotFor(walk, r.role, s.shot); if (shots.has(name)) p.push(`${t.id}/${k + 1}: screenshot ${name} is written twice`); shots.add(name); }
        }
      });
    }
  }
  return p;
}

/** The file a step's screenshot is saved as: the shot itself ("flat", fills the pack's slots) or "<role>-<shot>" ("by-role"). */
export function shotFor(walk, role, shot) {
  return walk?.shotLayout === "by-role" ? `${role}-${shot}` : shot;
}

/** Guide tasks for the runner (every role's tasks, screenshots renamed for the layout) and which role does each task. */
export function walkTasks(walk) {
  const tasks = [], roleOf = {};
  for (const r of walk.roles) for (const t of r.tasks) {
    roleOf[t.id] = r.role;
    tasks.push({ id: t.id, title: `${t.title} (${r.role})`, route: t.route, inDemo: t.inDemo,
      steps: t.steps.map((s) => ({ n: s.n, action: s.action, label: s.label, expect: s.expect, shot: s.shot ? shotFor(walk, r.role, s.shot) : null })) });
  }
  return { tasks, roleOf };
}

/** The sign-in for one role as a list of plain actions, values read from `env` by the names the walk gives.
 *  { ok: true, actions } or { ok: false, problem }. An action is {goto}, {clickIfPresent}, {click}, {fill, valueFrom} or {waitForPath}.
 *  `fill` actions carry the variable NAME (valueFrom), never the value, so a printed plan shows no password. */
export function signInPlan(walk, roleId, env = {}) {
  const si = walk.signIn ?? { method: "none" };
  const r = walk.roles.find((x) => x.role === roleId);
  if (!r) return { ok: false, problem: `no role ${roleId} in the walk` };
  const actions = [];
  if (si.method === "none" || si.method === "custom") return { ok: true, actions, method: si.method };
  actions.push({ goto: si.route ?? "/login" });
  if (si.method === "demo-card") {
    if (si.opener) actions.push({ clickIfPresent: si.opener });
    actions.push({ click: r.card });
  } else {
    for (const k of ["emailEnv", "passwordEnv"]) if (!env[r[k]]) return { ok: false, problem: `${roleId}: set ${r[k]} in the environment (the walk names it; the value never goes in git)` };
    actions.push({ fill: si.emailLabel, valueFrom: r.emailEnv }, { fill: si.passwordLabel, valueFrom: r.passwordEnv }, { click: si.submitLabel });
  }
  if (r.landsOn) actions.push({ waitForPath: r.landsOn, leave: si.route ?? "/login" });
  return { ok: true, actions, method: si.method };
}

/** 1.3.0: has the page landed? It must have LEFT the sign-in route first (before 1.3.0 a landsOn of "/" passed at once, even while the
 *  page was still on /login, because every path contains "/"). "/" then means exactly the root; any other landsOn is found in the path. */
export function landedOn(pathname, landsOn, signInRoute = "/login") {
  const clean = (x) => (x.length > 1 ? x.replace(/\/+$/, "") : x);
  const here = clean(pathname || "/");
  // (when the walk lands on the sign-in page itself, as a one-page demo does, there is nothing to leave)
  if (signInRoute && clean(landsOn) !== clean(signInRoute) && (here === clean(signInRoute) || here.startsWith(clean(signInRoute) + "/"))) return false;
  if (landsOn === "/") return here === "/";
  return here.includes(clean(landsOn));
}

// ---- 1.3.0: app hooks as plain data ----
// walk.hooks = {
//   act:       { "G-01/1": { kind: "fill", target: "Search", value: "made-up text" }, ... }   what a step does instead of the plain click
//   expect:    { "G-01/3": ["Saved.", "!Error"] }                                              text that must (or with !, must not) be on screen
//   roleFlip:  { "G-02/3": "admin" }                       before this step, carry on as another role of the walk
//   flipBy:    { method: "sign-in" } (default: sign out, sign in as that role) | { method: "select", label: "Signed in as", values: { admin: "admin" } }
//   stepRoute: { "G-01/4": "/leads" }                      open this route before the step
//   reason:    "Checked for the guide walk"                typed into the reason box of click-then-reason (default shown here)
// }
// kinds: fill (target = field label), choose (target = select label, value = option), click (target = button or link text),
//        click-then-confirm (target, confirm = button in the dialog, default "Confirm"),
//        click-then-reason (target, reasonLabel default "Reason", confirm default "Save"; the text is hooks.reason).
export const ACT_KINDS = ["fill", "choose", "click", "click-then-confirm", "click-then-reason"];
const STEP_KEY = /^([A-Z]{1,3}-[0-9]{2,})\/([0-9]+)$/;

function checkHooks(walk, p) {
  const h = walk.hooks;
  if (!h || typeof h !== "object" || Array.isArray(h)) { p.push("hooks must be an object"); return; }
  const known = new Set(["act", "expect", "roleFlip", "flipBy", "stepRoute", "reason"]);
  for (const k of Object.keys(h)) if (!known.has(k)) p.push(`hooks.${k} is not a known hook (use ${[...known].join(", ")})`);
  const steps = new Set(), roles = new Set((walk.roles ?? []).map((r) => r.role));
  for (const r of walk.roles ?? []) for (const t of r.tasks ?? []) for (const s of t.steps ?? []) steps.add(`${t.id}/${s.n}`);
  const keyOk = (part, key) => {
    if (!STEP_KEY.test(key)) { p.push(`hooks.${part}: "${key}" must look like G-01/2 (task id / step number)`); return false; }
    if (!steps.has(key)) { p.push(`hooks.${part}: "${key}" is not a step of this walk`); return false; }
    return true;
  };
  for (const [key, a] of Object.entries(h.act ?? {})) {
    if (!keyOk("act", key)) continue;
    if (!a || !ACT_KINDS.includes(a.kind)) { p.push(`hooks.act.${key}: kind must be one of ${ACT_KINDS.join(", ")}`); continue; }
    if (typeof a.target !== "string" || !a.target) p.push(`hooks.act.${key}: give a target (the label or button text)`);
    if (["fill", "choose"].includes(a.kind) && typeof a.value !== "string") p.push(`hooks.act.${key}: ${a.kind} needs a value`);
  }
  for (const [key, list] of Object.entries(h.expect ?? {})) if (keyOk("expect", key) && !(Array.isArray(list) && list.length && list.every((x) => typeof x === "string" && x.replace(/^!/, "")))) p.push(`hooks.expect.${key}: give a list of texts (start one with ! for text that must be absent)`);
  for (const [key, role] of Object.entries(h.roleFlip ?? {})) if (keyOk("roleFlip", key) && !roles.has(role)) p.push(`hooks.roleFlip.${key}: ${role} is not a role of this walk`);
  for (const [key, route] of Object.entries(h.stepRoute ?? {})) if (keyOk("stepRoute", key) && !(typeof route === "string" && route.startsWith("/"))) p.push(`hooks.stepRoute.${key} must be a path starting with /`);
  if (h.flipBy !== undefined) {
    const f = h.flipBy;
    if (!f || !["sign-in", "select"].includes(f.method)) p.push('hooks.flipBy.method must be "sign-in" or "select"');
    else if (f.method === "select") {
      if (typeof f.label !== "string" || !f.label) p.push("hooks.flipBy: select needs the label of the role switch");
      for (const role of Object.values(h.roleFlip ?? {})) if (!f.values || typeof f.values[role] !== "string") p.push(`hooks.flipBy.values has no value for ${role}`);
    }
  }
  if (h.reason !== undefined && !(typeof h.reason === "string" && h.reason.trim().length >= 3)) p.push("hooks.reason must be a short text");
}

/** The hooks as plain action lists per step key, for the browser side to run (role-walk.ts), plus the expect overrides.
 *  before[key]: [{goto}] [{signOut}, ...signInPlan actions] or [{select, value}]   act[key]: [{fill|choose, value}|{click}...] */
export function hookActions(walk, env = {}) {
  const h = walk.hooks ?? {}, before = {}, act = {};
  const add = (o, k, a) => { (o[k] ??= []).push(...a); };
  const flip = h.flipBy ?? { method: "sign-in" };
  for (const [key, role] of Object.entries(h.roleFlip ?? {})) {
    if (flip.method === "select") add(before, key, [{ select: flip.label, value: flip.values[role] }]);
    else { const plan = signInPlan(walk, role, env); add(before, key, [{ signOut: true }, ...(plan.ok ? plan.actions : [{ fail: plan.problem }])]); }
  }
  for (const [key, route] of Object.entries(h.stepRoute ?? {})) add(before, key, [{ goto: route }]);
  const reason = h.reason ?? "Checked for the guide walk";
  for (const [key, a] of Object.entries(h.act ?? {})) {
    if (a.kind === "fill") add(act, key, [{ fill: a.target, value: a.value }]);
    else if (a.kind === "choose") add(act, key, [{ choose: a.target, value: a.value }]);
    else if (a.kind === "click") add(act, key, [{ click: a.target }]);
    else if (a.kind === "click-then-confirm") add(act, key, [{ click: a.target }, { click: a.confirm ?? "Confirm" }]);
    else add(act, key, [{ click: a.target }, { fill: a.reasonLabel ?? "Reason", value: reason }, { click: a.confirm ?? "Save" }]);
  }
  return { before, act, expectOverrides: { ...(h.expect ?? {}) } };
}

// ---- 1.3.0: role map file ----
// One small file per app that says which role does each guide task (e2e/role-walk/role-walk.json style):
// { "roles": { "G-11": "owner", "G-12": "partner" }, "cards": { "owner": "Owner demo card text" }, "signIn": {...},
//   "roleOrder": [...], "roleSettings": { "owner": { "landsOn": "/dashboard" } }, "expectOverrides": { "G-14/5": ["!Team"] }, "hooks": {...} }
export function checkRoleMap(map) {
  const p = [];
  if (!map || typeof map !== "object" || Array.isArray(map)) return ["the role map must be a JSON object"];
  if (!map.roles || typeof map.roles !== "object" || !Object.keys(map.roles).length) p.push('roles: map each guide task id to a role, e.g. { "G-01": "owner" }');
  for (const [id, role] of Object.entries(map.roles ?? {})) {
    if (!TASK_ID.test(id)) p.push(`roles: "${id}" is not a guide task id (like G-01)`);
    if (typeof role !== "string" || !ROLE.test(role)) p.push(`roles.${id}: "${role}" must be a short role id (lower case, hyphens)`);
  }
  for (const k of ["cards", "roleSettings", "expectOverrides", "hooks"]) if (map[k] !== undefined && (typeof map[k] !== "object" || Array.isArray(map[k]))) p.push(`${k} must be an object`);
  return p;
}

/** A walk from the guide tasks and a role map file; expectOverrides become hooks.expect. Returns { walk, unassigned, problems }. */
export function walkFromRoleMap(guideTasks, map, opts = {}) {
  const problems = checkRoleMap(map);
  if (problems.length) return { walk: null, unassigned: [], problems };
  const { walk, unassigned } = walkFromPack(guideTasks, map.roles, { name: map.walk ?? opts.name, cards: map.cards, signIn: map.signIn, roleOrder: map.roleOrder, roleSettings: map.roleSettings });
  const hooks = { ...(map.hooks ?? {}) };
  if (map.expectOverrides) hooks.expect = { ...(hooks.expect ?? {}), ...map.expectOverrides };
  if (Object.keys(hooks).length) walk.hooks = hooks;
  if (map.shotLayout) walk.shotLayout = map.shotLayout;
  return { walk, unassigned, problems: checkRoleWalk(walk).concat(unassigned.map((id) => `${id}: no role in the role map`)) };
}

// ---- 1.3.0: shot plan with a preflight ----
/** Every screenshot the walk will save, per profile, and what would stop the run before a browser starts.
 *  opts: { profiles: [{name}], expectedShots: ["G-01-1.png", ...] (the pack's slots), have: { playwright: bool, browser: bool } }.
 *  Returns { jobs: [{ task, role, step, file, profile }], problems, notRun } - notRun lists what is missing to take the pictures here. */
export function shotPlan(walk, opts = {}) {
  const problems = checkRoleWalk(walk), jobs = [];
  if (problems.length) return { jobs, problems, notRun: [] };
  const { tasks, roleOf } = walkTasks(walk);
  const profiles = opts.profiles?.length ? opts.profiles : [null];
  const files = new Set();
  for (const t of tasks) {
    if (!t.inDemo || t.route === null) continue;
    for (const s of t.steps) if (s.shot) for (const pr of profiles) {
      const file = pr ? s.shot.replace(/(\.[^.]+)$/, `-${pr.name}$1`) : s.shot;
      if (files.has(file)) problems.push(`${t.id}/${s.n}: ${file} would be written twice`);
      files.add(file); jobs.push({ task: t.id, role: roleOf[t.id], step: s.n, file, profile: pr?.name ?? "" });
    }
  }
  const made = new Set(jobs.map((j) => (j.profile ? j.file.replace(`-${j.profile}`, "") : j.file)));
  for (const slot of opts.expectedShots ?? []) if (!made.has(slot)) problems.push(`the pack expects ${slot} but no step of the walk saves it`);
  const notRun = [];
  if (opts.have && !opts.have.playwright) notRun.push("@playwright/test is not installed");
  if (opts.have && !opts.have.browser) notRun.push("no browser for Playwright here");
  return { jobs, problems, notRun };
}

/** A walk from a user-guide pack's own output (rules/user-guide-template: out/guide-tasks.json and out/guide-roles.json).
 *  `cards` maps role id -> demo card text (or give `signIn` and per-role env names in `roleSettings`). Tasks keep their G- ids
 *  and shot names, so the screenshots land in the pack's slots. Tasks whose role is not in the map are reported, not dropped silently. */
export function walkFromPack(guideTasks, roleMap, opts = {}) {
  const by = new Map(), unassigned = [];
  for (const t of guideTasks) {
    const role = roleMap[t.id];
    if (!role) { unassigned.push(t.id); continue; }
    if (!by.has(role)) by.set(role, []);
    by.get(role).push(t);
  }
  const order = opts.roleOrder ?? [...by.keys()];
  const roles = order.filter((r) => by.has(r)).map((role) => ({ role, ...(opts.cards?.[role] ? { card: opts.cards[role] } : {}), ...(opts.roleSettings?.[role] ?? {}), tasks: by.get(role) }));
  return { walk: { walk: opts.name ?? "pack walk", signIn: opts.signIn ?? { method: "demo-card", route: "/login" }, shotLayout: "flat", roles }, unassigned };
}

/** Per-role totals from the runner's results file rows ({id, status, profile?}) and the task -> role map. */
export function summariseWalk(rows, roleOf) {
  const roles = {};
  for (const role of new Set(Object.values(roleOf))) roles[role] = { pass: 0, fail: 0, skip: 0, notRun: 0, failed: [] };
  const seen = new Set();
  for (const row of rows) {
    const role = roleOf[row.id]; if (!role) continue;
    seen.add(row.id);
    const s = roles[role];
    if (row.status === "pass") s.pass++; else if (row.status === "skip") s.skip++; else { s.fail++; s.failed.push(row.profile ? `${row.id} [${row.profile}]` : row.id); }
  }
  for (const [id, role] of Object.entries(roleOf)) if (!seen.has(id)) roles[role].notRun++;
  const ok = Object.values(roles).every((s) => s.fail === 0 && s.notRun === 0);
  return { ok, roles };
}

/** The summary as a short markdown table (one line per role) for a CI step summary or a build report. */
export function walkSummaryMarkdown(summary, title = "Role walk") {
  const lines = [`### ${title}: ${summary.ok ? "every role passed" : "NOT all roles passed"}`, "", "| Role | Passed | Failed | Skipped | Not run |", "|---|---|---|---|---|"];
  for (const [role, s] of Object.entries(summary.roles)) lines.push(`| ${role} | ${s.pass} | ${s.fail}${s.failed.length ? ` (${s.failed.join(", ")})` : ""} | ${s.skip} | ${s.notRun} |`);
  return lines.join("\n") + "\n";
}
