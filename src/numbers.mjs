// Whole-number input, read strictly. Number() alone takes "0x10" as 16, "1e1" as 10, "  " as 0 and true as 1, so a count
// typed or sent oddly could be saved as something nobody meant. Only plain digits (or an integer number) count; anything
// else, including "1 234" and "2,5", is refused (NaN) rather than guessed.
/** v -> an integer, or NaN when it is not plainly a whole number. */
export function wholeNumber(v) {
  if (typeof v === 'number') return Number.isSafeInteger(v) ? v : NaN;
  if (typeof v === 'string' && /^\s*\d{1,9}\s*$/.test(v)) return Number(v.trim());
  return NaN;
}
