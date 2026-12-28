// Round 38 (25 Dec 2026): clients never see internal or test words, even before the owner runs the reviewed SQL.
// The live sample rows on the shared database still read "Demo Requester One", "Demo Gate A", "DEMO 001 GP", "Demo: team to shaft"
// and two test-trip purposes. database/supabase/fixes/2026-12-25-client-wording.sql and 2026-12-25-round38-trip-purposes.sql fix the
// rows themselves (REVIEWED, NOT APPLIED: the owner runs them). Until then every database answer src/supabase-store.mjs reads passes
// through cleanValue, so screens, PDFs and reports show the same words those files will write. After they run nothing matches.
// Nothing here writes to the database; real people, places and trips never carry these exact values.

/** Sample people stored as name "Demo" + a role word as the surname: the surname -> the ordinary name (ids never change). */
const PEOPLE = {
  'Requester One': ['Thabo', 'Mokoena'], 'Requester Two': ['Palesa', 'Nkosi'], 'Controller': ['Johan', 'van Wyk'],
  'Supervisor': ['Refilwe', 'Molefe'], 'Driver One': ['Sizwe', 'Ndlovu'], 'Driver Two': ['Kagiso', 'Sithole'],
};
/** Phrases replaced wherever they appear in a text (notices repeat names and places inside sentences). Longest first. */
const PHRASES = [
  ['Demo Requester One', 'Thabo Mokoena'], ['Demo Requester Two', 'Palesa Nkosi'], ['Demo Controller', 'Johan van Wyk'],
  ['Demo Supervisor', 'Refilwe Molefe'], ['Demo Driver One', 'Sizwe Ndlovu'], ['Demo Driver Two', 'Kagiso Sithole'],
  ['Demo Rotables Depot', 'Rotables depot'], ['Demo Gate A', 'Main gate'], ['Demo Shaft 1', 'Shaft 1'], ['Demo Hostel', 'Hostel'],
  ['Demo Depot', 'Depot'], ['Demo Operation', 'Marula Mine'], ['Demo Site', 'Main site'], ['DEMO 001 GP', 'TDK 001 GP'], ['DEMO 002 GP', 'TDK 002 GP'],   // client-language: ok title-case (stored sample values being replaced; never shown)
];
/** Whole stored values with their own wording (the same as the reviewed SQL). */
const EXACT = {
  'Demo: example rejection': 'Team to shaft for the inspection',
  'Demo: example cancellation': 'Collect a visitor',
  'Demo: no truck available that day': 'No truck available that day',
  'WALK-1202 reports proof': 'Reports for the hostel office',
  'Showroom audit check': 'Site visit',
};

/** One stored text in client words. */
export function cleanText(v) {
  if (typeof v !== 'string') return v;
  if (EXACT[v]) return EXACT[v];
  let s = v;
  if (/^Demo: /.test(s)) { s = s.slice(6); s = s.charAt(0).toUpperCase() + s.slice(1); }   // "Demo: shift change" -> "Shift change"
  if (s.includes('Demo') || s.includes('DEMO')) for (const [a, b] of PHRASES) s = s.split(a).join(b);
  return s;
}

/** Any JSON value from the database, cleaned all the way down. Objects keep their keys; only text changes. */
export function cleanValue(v) {
  if (typeof v === 'string') return cleanText(v);
  if (Array.isArray(v)) return v.map(cleanValue);
  if (v && typeof v === 'object') {
    if (v.name === 'Demo' && typeof v.surname === 'string' && PEOPLE[v.surname]) {
      const [name, surname] = PEOPLE[v.surname];
      return cleanValue({ ...v, name, surname });
    }
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = cleanValue(x);
    return out;
  }
  return v;
}
