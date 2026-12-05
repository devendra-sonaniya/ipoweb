/**
 * ISIN (ISO 6166) helpers. Used by Quick Paste, the IPO API and the Groww instrument resolver.
 * An ISIN is never inferred from a company name: it is only accepted when supplied and valid.
 */

/** 2-letter country code + 9 alphanumerics + 1 check digit. */
const ISIN_FORMAT = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

/** ISO 6166 check digit: letters → numbers (A=10 … Z=35), then the Luhn algorithm. */
function hasValidCheckDigit(isin: string) {
  const digits = isin.split("").map((ch) => (/[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch)).join("");
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

/** Trim, remove inner spaces and uppercase ("  ine101p 01016 " → "INE101P01016"). */
export const cleanISIN = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, "").toUpperCase() : "");

export function isValidISIN(value: unknown) {
  const v = cleanISIN(value);
  return ISIN_FORMAT.test(v) && hasValidCheckDigit(v);
}

/**
 * Result of reading an incoming ISIN value:
 *  - "EMPTY"   → nothing supplied (keep whatever is stored)
 *  - "INVALID" → supplied but malformed (reject; never stored)
 *  - otherwise the normalised ISIN
 */
export function parseISINInput(value: unknown): string | "EMPTY" | "INVALID" {
  const v = cleanISIN(value);
  if (!v) return "EMPTY";
  return isValidISIN(v) ? v : "INVALID";
}

/** Keeps an existing valid ISIN when the incoming value is empty; a valid new value replaces it. */
export function mergeISIN(existing: unknown, incoming: unknown): string | undefined {
  const next = parseISINInput(incoming);
  if (next !== "EMPTY" && next !== "INVALID") return next;
  return isValidISIN(existing) ? cleanISIN(existing) : undefined;
}

export const ISIN_ERROR = "ISIN must be a valid 12-character ISIN (e.g. INE…), with a correct check digit.";
