/** Client-safe number formatting for market values ("--" when unknown). */
export function formatMarketNumber(value: number | null, digits = 2) {
  return value === null ? "--" : value.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatSigned(value: number | null, digits = 2, suffix = "") {
  if (value === null) return "--";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`;
}
