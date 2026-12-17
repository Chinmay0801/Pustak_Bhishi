// Marathi (Devanagari) digits ०-९ → 0-9, so "१२" and "12" are the same book
// number and either can be typed in a search.
export function toLatinDigits(value) {
  return String(value ?? '').replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

// A phone number as its last 10 digits ("+91 98765-43210" → "9876543210"),
// or '' when it has fewer than 10 digits.
export function normPhone(value) {
  const digits = toLatinDigits(value).replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}
