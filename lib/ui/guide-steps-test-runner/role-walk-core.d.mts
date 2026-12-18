// Types for role-walk-core.mjs (ui/guide-steps-test-runner 1.4.0).
import type { GuideTask, GuideRow } from "./guide-steps";

export type RoleWalkSignIn =
  | { method: "none" | "custom"; route?: string }
  | { method: "demo-card"; route?: string; opener?: string }
  | { method: "form"; route?: string; opener?: string; emailLabel: string; passwordLabel: string; submitLabel: string };
export type WalkRole = { role: string; card?: string; emailEnv?: string; passwordEnv?: string; landsOn?: string; landsOnText?: string; tasks?: GuideTask[] };
export type ActHook = { kind: "fill" | "choose" | "click" | "click-then-fill" | "click-then-confirm" | "click-then-reason"; target: string; value?: string; field?: string; confirm?: string; reasonLabel?: string };
export type WalkHooks = {
  act?: Record<string, ActHook | ActHook[]>; expect?: Record<string, string[]>; roleFlip?: Record<string, string>;
  flipBy?: { method: "sign-in" } | { method: "select"; label: string; values: Record<string, string> };
  stepRoute?: Record<string, string>; reason?: string;
};
export type RoleWalk = { walk: string; signIn?: RoleWalkSignIn; shotLayout?: "flat" | "by-role"; roles: WalkRole[]; hooks?: WalkHooks };
export type SignInAction =
  | { goto: string } | { clickIfPresent: string } | { click: string } | { fill: string; valueFrom: string } | { waitForPath: string; leave?: string } | { waitForText: string };
export type HookAction = SignInAction | { signOut: true } | { select: string; value: string } | { choose: string; value: string } | { fill: string; value: string } | { fail: string };
export type RoleMap = { walk?: string; roles: Record<string, string>; cards?: Record<string, string>; signIn?: RoleWalkSignIn; roleOrder?: string[];
  roleSettings?: Record<string, Partial<Omit<WalkRole, "role" | "tasks">>>; expectOverrides?: Record<string, string[]>; hooks?: WalkHooks; shotLayout?: "flat" | "by-role" };
export type ShotJob = { task: string; role: string; step: number; file: string; profile: string };
export type RoleSummary = { pass: number; fail: number; skip: number; notRun: number; failed: string[] };

export function checkRoleWalk(walk: unknown): string[];
export function shotFor(walk: Pick<RoleWalk, "shotLayout">, role: string, shot: string): string;
export function walkTasks(walk: RoleWalk): { tasks: GuideTask[]; roleOf: Record<string, string> };
export function signInPlan(walk: RoleWalk, roleId: string, env?: Record<string, string | undefined>):
  { ok: true; actions: SignInAction[]; method: string } | { ok: false; problem: string };
export function walkFromPack(guideTasks: GuideTask[], roleMap: Record<string, string>, opts?: {
  name?: string; signIn?: RoleWalkSignIn; cards?: Record<string, string>; roleOrder?: string[];
  roleSettings?: Record<string, Partial<Omit<WalkRole, "role" | "tasks">>>;
}): { walk: RoleWalk; unassigned: string[] };
export function summariseWalk(rows: Pick<GuideRow, "id" | "status" | "profile">[], roleOf: Record<string, string>): { ok: boolean; roles: Record<string, RoleSummary> };
export function walkSummaryMarkdown(summary: { ok: boolean; roles: Record<string, RoleSummary> }, title?: string): string;
export function landedOn(pathname: string, landsOn: string, signInRoute?: string): boolean;
export const ACT_KINDS: string[];
export function hookActions(walk: RoleWalk, env?: Record<string, string | undefined>): { before: Record<string, HookAction[]>; act: Record<string, HookAction[]>; expectOverrides: Record<string, string[]> };
export function checkRoleMap(map: unknown): string[];
export function walkFromRoleMap(guideTasks: GuideTask[], map: RoleMap, opts?: { name?: string }): { walk: RoleWalk | null; unassigned: string[]; problems: string[] };
export function shotPlan(walk: RoleWalk, opts?: { profiles?: { name: string }[]; expectedShots?: string[]; have?: { playwright: boolean; browser: boolean } }): { jobs: ShotJob[]; problems: string[]; notRun: string[] };
export function routeWithId(route: string, currentUrl: string): { ok: true; route: string } | { ok: false; problem: string };
