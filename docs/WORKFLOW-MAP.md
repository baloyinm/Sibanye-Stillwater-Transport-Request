# Workflow map: TripDesk (rule W2)

One workflow: a trip request. Built from `src/workflow.mjs` (`buildActions`), the settings it reads (`APPROVAL_CHAIN`,
`DRIVER_ACCEPT`) and the "My work" order (`workOrder`). "Task" here means: the trip moves to the top of that person's list
under **Needs you now** with a primary **Open trip** button and a "Next:" line, and (with `NOTIFY` on) a notice.
Time allowed is not set for any step: how fast each step must happen is an owner decision (PLAN.md Q1). A trip whose
chosen time has passed while it still waits is marked **Late** and goes to the top.

| # | Step | Role | Button | From → to | Next step, who | Task for the next person |
|---|---|---|---|---|---|---|
| 1 | Ask for a trip | requester | Send request | (new) → pending | approve (controller), or endorse (supervisor) when `APPROVAL_CHAIN=two` | yes: Needs you now and a hand-off notice for every controller (every supervisor when two-step); requester gets a notice |
| 2a | Endorse (two-step only) | supervisor | Endorse trip | pending → endorsed | approve, controller | yes: Needs you now and a hand-off notice for every controller; requester notice |
| 2b | Approve | controller | Approve trip | pending (endorsed when two-step) → approved | assign, controller | yes: stays with the controller (assign); requester notice |
| 2c | Reject (reason required) | controller, supervisor (two-step) | Reject trip | pending / endorsed → rejected | none, closed | requester notice with the reason |
| 3 | Assign a driver (nearest free first) | controller | Assign a driver | approved → assigned, or offered when `DRIVER_ACCEPT=accept` | start (driver), or accept / decline (driver) | yes: Needs you now for the driver; driver and requester notices |
| 3a | Accept (accept mode) | driver | Accept this trip | offered → assigned | start, driver | yes: stays with the driver; requester notice |
| 3b | Decline (accept mode) | driver | Decline this trip | offered → approved | assign, controller | yes: Needs you now and a hand-off notice for every controller; requester notice |
| 4 | Start | driver | Start the trip | assigned → in_progress | complete, driver | yes: stays with the driver; requester notice |
| 5 | Complete | driver | Mark trip complete | in_progress → completed | none, closed | requester notice |
| - | Remove driver | controller | Remove driver | offered / assigned → approved | assign, controller | yes: controller; driver and requester notices |
| - | Cancel | controller, requester (own trip) | Cancel trip | any open status before the trip starts → cancelled | none, closed | requester and driver notices; controllers get a notice when the requester cancels |
| - | Write a message | anyone on the trip | Send message | (no change) | the others read it | notice to the others on the trip (never the words); see docs/MESSAGING.md |

Who may decide (separation of duties, `dutyConflict` in `src/workflow.mjs`, from business/approval-gate-chain-rule):
the person who asked for a trip never endorses, approves or rejects it (they withdraw it with Cancel), and in the two-step
chain the person who endorsed a trip does not also approve it. Both are refused on the server with a plain sentence, and the
buttons are not shown. Who sees which trips (`rideScope`): controller and supervisor every trip, a requester their own, a
driver the trips given to them, any other role none. Each step moves a trip only from the status it was read in, so a
double press or two controllers at once give one result and one "refresh and try again"; a driver holds one live trip at a
time (in the hosted database once `database/supabase/004_one_busy_trip_per_driver.sql` is applied).

Checks (rule W5): `tests/approval-sweep.test.mjs` (who may decide, double presses, closed trip lists, strict counts), `tests/app.test.mjs` ("My work" order per role), `tests/workflow.test.mjs` (who may do what, order),
`tests/settings.test.mjs` (two-step and accept mode end to end), `tests/trip-messages.test.mjs` (who is told about messages),
`tests/handoff.test.mjs` (hand-off notices to the next role, never to the person who acted, none with `NOTIFY=off`),
`tests/r43-double-press.test.mjs` (round 43: Assign, Start and Complete pressed twice at once: one completion, one history line,
one notice to the requester; the second press is refused with a reason), `tests/r42-roles.test.mjs` (who may press each button).
Not built: a supervisor team view with reassign; a step deadline per status (owner decision). The browser walk per role
(`npx playwright test`) is NOT RUN: `@playwright/test` is not in this repo's manifest; round 42 walked the sample sign-in in Chromium instead.
Checked against the screens and buttons on 29 Dec 2026: the steps and button names above are current.
