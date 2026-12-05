/**
 * Conservative mapping from an IPO company name to a Groww equity instrument (pure, testable).
 *
 * The IPO records have no NSE/BSE symbol, so the name is matched against Groww's official
 * instruments file. A match is accepted only when it is unambiguous; otherwise null
 * (the UI then shows "Live Price Unavailable" rather than risking another company's price).
 */
export type GrowwEquity = { exchange: "NSE" | "BSE"; tradingSymbol: string; name: string; isin: string };

const SUFFIXES = new Set(["limited", "ltd", "the"]);

/** "TEMPSENS INSTRUMENTS (INDIA) LIMITED" → ["tempsens", "instruments", "india"]. */
export function nameTokens(name: string) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9.]+/g, " ").split(" ")
    .map((t) => t.replace(/\.+$/, "").replace(/\./g, ""))
    .filter((t) => t && !SUFFIXES.has(t));
}

/** Equity shares only: ISIN security code "01" (e.g. INE123A01016); excludes debentures, bonds, etc. */
export const isEquityISIN = (isin: string) => /^IN[EF][A-Z0-9]{4}01[A-Z0-9]{3}$/i.test(isin.trim());

/**
 * Groww names are often abbreviated ("Tempsens Instrum.(I)"). Each Groww token must be a prefix
 * of the IPO token at the same position, all Groww tokens must be used, and the first token must
 * match exactly. IPO names may have extra trailing words only after every Groww token matched.
 */
export function namesMatch(ipoName: string, growwName: string) {
  const ipo = nameTokens(ipoName);
  const groww = nameTokens(growwName);
  // A trailing country initial such as "(I)" may be absent from the IPO name.
  while (groww.length > ipo.length && groww.at(-1)!.length === 1) groww.pop();
  if (!groww.length || !ipo.length || groww.length > ipo.length || groww[0] !== ipo[0]) return false;
  if (groww.length === 1 && ipo.length > 2) return false; // a single short word is too weak
  return groww.every((t, i) => ipo[i].startsWith(t));
}

/** Unique equity match on the first exchange (in order) that has exactly one; otherwise null. */
export function matchIPOToEquity(ipoName: string, candidates: GrowwEquity[], exchanges: readonly ("NSE" | "BSE")[]): GrowwEquity | null {
  for (const exchange of exchanges) {
    const hits = candidates.filter((c) => c.exchange === exchange && isEquityISIN(c.isin) && namesMatch(ipoName, c.name));
    const isins = new Set(hits.map((h) => h.isin));
    if (hits.length === 1 || (hits.length > 1 && isins.size === 1 && new Set(hits.map((h) => h.tradingSymbol)).size === 1)) return hits[0];
    if (hits.length > 1) return null; // ambiguous on the preferred exchange: do not guess
  }
  return null;
}

export type InstrumentRequest = { name: string; exchanges: readonly ("NSE" | "BSE")[]; isin?: string | null; symbol?: string | null };
export type InstrumentResolution =
  | { exchange: "NSE" | "BSE"; tradingSymbol: string; via: "ISIN" | "STORED_SYMBOL" | "NAME"; growwName?: string }
  | null;

/** Normalised ISIN, or null unless it is a valid-looking equity-share ISIN. */
export function equityISIN(value?: string | null) {
  const v = (value ?? "").trim().toUpperCase();
  return isEquityISIN(v) ? v : null;
}

/**
 * Resolution priority:
 *  1. ISIN (when recorded): exact match on an equity row, first exchange in order with exactly one
 *     instrument. Zero or several matches → null (no fallback to names: the identifier is authoritative).
 *  2. A stored, verified exchange symbol (e.g. nseSymbol) → used as is.
 *  3. Strict name matching, only when no stable identifier exists.
 */
export function resolveInstrument(req: InstrumentRequest, candidates: GrowwEquity[]): InstrumentResolution {
  const isin = equityISIN(req.isin);
  if (req.isin && !isin) return null; // a recorded but invalid ISIN is never ignored silently
  if (isin) {
    for (const exchange of req.exchanges) {
      const hits = candidates.filter((c) => c.exchange === exchange && c.isin.trim().toUpperCase() === isin);
      const symbols = new Set(hits.map((h) => h.tradingSymbol));
      if (symbols.size === 1) return { exchange, tradingSymbol: hits[0].tradingSymbol, via: "ISIN", growwName: hits[0].name };
      if (symbols.size > 1) return null; // ambiguous on this exchange
    }
    return null;
  }
  const stored = req.symbol?.trim();
  if (stored) return { exchange: req.exchanges.includes("NSE") ? "NSE" : req.exchanges[0], tradingSymbol: stored, via: "STORED_SYMBOL" };
  const byName = matchIPOToEquity(req.name, candidates, req.exchanges);
  return byName ? { exchange: byName.exchange, tradingSymbol: byName.tradingSymbol, via: "NAME", growwName: byName.name } : null;
}
