# POPIA pack (DRAFT for the Information Officer)

Status: **draft, 16 Dec 2026, not reviewed.** Written from the code and the database files, not legal advice. The
responsible party is the organisation that runs TripDesk for its own people ("the organisation" below); whoever hosts or
builds it for them is an operator. Every lawful basis, period and wording here is a **proposal** for the Information Officer
(and an attorney where marked) to confirm or change. Nothing here is a real person's data: the demo uses made-up people.

## 1. Records of processing (proposals)
| # | Activity | Purpose | Whose information | Proposed lawful basis (s11(1)) | Who may see it in the app |
|---|---|---|---|---|---|
| A | Trip requests and dispatch | Ask for, approve, assign and complete work transport of people or parts | Employees and contractors who ask for trips; drivers | (b) needed for the employment or service contract, or (f) the organisation's legitimate interest in moving its people safely; **confirm** | The requester (own trips), the assigned driver (own trips), controllers and supervisors (all trips) |
| B | Driver position and availability | Pick the nearest free driver; show where the trip is | Drivers | (f) legitimate interest in dispatch and safety; **confirm, and whether drivers must be told separately** | Controllers; the requester and driver while the trip is assigned or under way |
| C | Notices, trip messages and email/SMS | Tell the people on a trip what happened; let them write to each other about the trip | Requesters, drivers, controllers, supervisors | (b) or (f), as for A | The people on that trip; controllers and supervisors (all trips) |
| D | Sign-in and security | Let people in, keep others out, slow down password guessing | Everyone with an account | (f) legitimate interest in security | Nobody in the app (server only); database admins for support |
| E | Reports | Count trips by status, site, vehicle and driver | As A | (f) legitimate interest in running the service | Controllers and supervisors; the CSV download is for controllers only |

## 2. Tables and the personal information in them
Every table the app creates is listed here (a test, `tests/popia-pack.test.mjs`, fails when a new table is not).
MariaDB names first, the Supabase name in brackets.

| Table | Activity | Personal information | Removed or kept |
|---|---|---|---|
| users (transport_users) | D | email address, password (one-way scrypt hash only), role, optional mobile number | kept while the account exists |
| profiles (transport_profiles) | A | name, surname, employee number, operation, site, role | kept while the account exists |
| drivers (transport_drivers) | A, B | name, surname, employee number, operation, vehicle type and registration, last position and its time, available or not | position overwritten by each new one; kept while the account exists |
| rides (transport_rides) | A, E | who asked, which driver, pickup and destination (names and map positions), purpose, parts list, cost centre, times, rejection reason | after the retention period: addresses, positions, purpose, reason, parts list and cost centre become `[removed]` or empty |
| ride_events (transport_ride_events) | A | who did which step and when; a note (driver name or rejection reason) | after the retention period: notes emptied |
| notices (transport_notices) | C | a short line to one person naming the trip (pickup and destination) | after the retention period: **deleted** (they repeat the addresses) |
| trip_messages (transport_trip_messages) | C | who wrote, when, and the words | after the retention period: words become `[removed]` |
| auth_rate_limits (transport_auth_rate_limits) | D | the email address typed at sign-in, or the device's internet (IP) address, and the time of the try | removed once older than 15 minutes, at the next sign-in try |
| places (transport_places) | A | none (site names and map positions) | kept |
| transport_sessions (Supabase only) | D | the account a browser session belongs to | removed at sign-out or when the session ends |
| transport_demo_reset_log (Supabase demo only) | D | who reset the demo (owner or admin, no name) and counts | demo only; never in a client install |

Email and SMS: with `NOTIFY=messages`, each message goes through the delivery mode; the in-app log keeps only time,
channel and outcome (no address, no words). No provider is connected (docs/MESSAGING.md).

## 3. Retention (Q10)
- Default: finished trips (completed, rejected, cancelled) older than **730 days** are anonymised by
  `scripts/retention.mjs` (dry run first; `--apply` to change). **Period to be confirmed** by the Information Officer.
- Names and employee numbers stay in the people tables while the person has an account; removing a person who has left
  is a manual step today (**decision**: how long after someone leaves).

## 4. Rights of the people in it (not built)
Access, correction and deletion requests are handled outside the app today. The library has `ui/popia-request-screens`
and `business/popia-request-clock` for a later build (**decision**: whether TripDesk needs them or the organisation's
existing process is enough).

## 5. Privacy notice (draft wording for the sign-in page and the staff handbook)
> **How TripDesk uses your information.** [Organisation] uses TripDesk to arrange work transport. When you ask for a trip
> we keep your name, employee number, site, the places you are picked up and dropped off, the time and the reason you
> give. If you are a driver we also keep your vehicle, whether you are available and your last shared position while you
> are on duty. The people on a trip can write messages to each other about it. Your trip details are seen by the
> transport controllers and supervisors, and by the driver of your trip. We use them only to run work transport and to
> report on it. After [730 days] the addresses, reasons and messages of finished trips are removed. You may ask to see or
> correct your information, or object to its use, by contacting the Information Officer at [contact]. You may also
> complain to the Information Regulator.

Before real data (from PILOT-READINESS.md): the Information Officer confirms sections 1, 3 and 5; an attorney checks the
lawful basis for driver positions; the organisation decides who may see which trips (today every controller and
supervisor sees all trips).
