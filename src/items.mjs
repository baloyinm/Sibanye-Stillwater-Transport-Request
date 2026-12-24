// Parts (rotables) list for a parts trip: each line is a quantity, a part and an optional reference.
// The line reader is a plain-JavaScript port of split_line in the library's data/item-list-intake-script 1.0.1
// ("2 x Seal kit", "Seal kit x 2", "2 off Seal kit", "Seal kit qty: 2"): nothing is guessed, a missing quantity stays
// missing. Stored in the trip's existing `items` text column, one canonical line per part, so no database change is needed:
//   "2 x Seal kit [ref SK-01]"
import { wholeNumber } from './numbers.mjs';
export const MAX_ITEMS = 20, MAX_DESC = 100, MAX_QTY = 999, MAX_REF = 30;
const REF_OK = /^[\w./ -]+$/;

/** One free-text line -> { description, qty (number or null), ref (string or null) }. */
export function readItemLine(text) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/^[-•*\s]+/, '');
  let ref = null;
  const r = t.match(/\s*\[(?:ref\s*)?([^\]]*)\]\s*$/i);
  if (r) { ref = r[1].trim() || null; t = t.slice(0, r.index).trim(); }
  let m = t.match(/^(\d+)\s*(?:x|×|off)\s+(.+)$/i);
  if (m) return { description: m[2].trim(), qty: Number(m[1]), ref };
  m = t.match(/^(.+?)(?:\s*[,;:-]\s*|\s+)(?:x|×|qty:?|quantity:?)\s*(\d+)\s*$/i);
  if (m) return { description: m[1].trim(), qty: Number(m[2]), ref };
  return { description: t, qty: null, ref };
}

export const formatItem = ({ description, qty, ref }) => `${qty == null ? '' : `${qty} x `}${description}${ref ? ` [ref ${ref}]` : ''}`;

/** Read the stored text back into rows (for the trip page and the trip sheet). */
export const itemsOf = (stored) => String(stored ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map(readItemLine);

/**
 * Check what the requester sent. `input` is either a list of { qty, description, ref } (the form) or text with one part
 * per line (older clients). The form must give a whole quantity of 1 to 999 for every part; a text line with no quantity
 * is kept without one (never guessed). Returns { items, text } or { error } with one plain sentence.
 */
export function checkItems(input) {
  const fromForm = Array.isArray(input);
  const rows = fromForm
    ? input.map((x) => ({ description: String(x?.description ?? '').replace(/\s+/g, ' ').trim(), qty: x?.qty === '' || x?.qty == null ? null : wholeNumber(x.qty), ref: String(x?.ref ?? '').trim() || null }))
        .filter((x) => x.description || x.qty != null || x.ref)
    : String(input ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map(readItemLine);
  if (!rows.length) return { error: 'List the parts to move: a quantity and the part for each line.' };
  if (rows.length > MAX_ITEMS) return { error: `List at most ${MAX_ITEMS} parts.` };
  for (const [i, x] of rows.entries()) {
    const n = `Part ${i + 1}`;
    if (!x.description) return { error: `${n}: say which part.` };
    if (x.description.length > MAX_DESC) return { error: `${n}: keep the part under ${MAX_DESC} characters.` };
    if (/[\[\]]/.test(x.description)) return { error: `${n}: leave out square brackets.` };
    if (x.qty == null) { if (fromForm) return { error: `${n}: say how many (1 to ${MAX_QTY}).` }; }
    else if (!Number.isInteger(x.qty) || x.qty < 1 || x.qty > MAX_QTY) return { error: `${n}: the quantity must be a whole number from 1 to ${MAX_QTY}.` };
    if (x.ref && (x.ref.length > MAX_REF || !REF_OK.test(x.ref))) return { error: `${n}: the reference may have letters, numbers, spaces, dots, dashes or slashes (up to ${MAX_REF}).` };
  }
  return { items: rows, text: rows.map(formatItem).join('\n') };
}
