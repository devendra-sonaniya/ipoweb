export type GMPHistoryItem = {
  date: string;
  value: string;
};

export type GMPSourceIPO = {
  priceBand?: unknown;
  gmp?: unknown;
  gmpHistory?: unknown;
  lastUpdated?: unknown;
};

export function getCurrentGMP(
  gmp: unknown,
  history: unknown
): string {
  if (Array.isArray(history)) {
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const item = history[index];
      if (!item || typeof item !== "object") continue;

      const value = (item as { value?: unknown }).value;
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }

  return typeof gmp === "string" ? gmp.trim() : "";
}

function parseAmount(value: string) {
  const matches = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/g);
  if (!matches?.length) return null;
  const amount = Number(matches.at(-1));
  return Number.isFinite(amount) ? amount : null;
}

export function getEstimatedListingGain(priceBand: unknown, currentGMP: unknown) {
  if (typeof priceBand !== "string" || typeof currentGMP !== "string") return "";
  const upperPrice = parseAmount(priceBand);
  const gmpAmount = parseAmount(currentGMP);
  if (!upperPrice || gmpAmount === null) return "";
  return `${((gmpAmount / upperPrice) * 100).toFixed(1)}%`;
}

export function deriveGMPMetrics(ipo: GMPSourceIPO) {
  const currentGMP = getCurrentGMP(ipo.gmp, ipo.gmpHistory);
  return {
    currentGMP,
    estimatedGain: getEstimatedListingGain(ipo.priceBand, currentGMP),
  };
}

function timestampValue(value: string) {
  const cleaned = value.replace(/\s+/g, " ").trim();
  const named = cleaned.match(/^(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})(?:[,\s]+(\d{1,2})[.:](\d{2})\s*(AM|PM)?)?$/i);
  const numeric = cleaned.match(/^(\d{1,2})[./-](\d{1,2})[.,/\s-]+(\d{4})(?:[,\s]+(\d{1,2})[.:](\d{2})\s*(AM|PM)?)?$/i);
  const isoLocal = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (named || numeric || isoLocal) {
    const match = (named || numeric || isoLocal)!;
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const year = Number(isoLocal ? match[1] : match[3]);
    const month = named ? months.indexOf(match[2].slice(0, 3).toLowerCase()) : Number(match[2]) - 1;
    const day = Number(isoLocal ? match[3] : match[1]);
    let hour = Number(match[4] || 0);
    const minute = Number(match[5] || 0);
    const second = isoLocal ? Number(match[6] || 0) : 0;
    const period = isoLocal ? undefined : match[6]?.toUpperCase();
    if (month < 0 || month > 11 || hour > 23 || minute > 59 || second > 59) return null;
    if (period) {
      if (hour < 1 || hour > 12) return null;
      hour = hour % 12 + (period === "PM" ? 12 : 0);
    }
    const date = new Date(Date.UTC(year, month, day, hour, minute, second));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) return null;
    // Admin-entered times without an offset are India local time, not browser/server local time.
    return date.getTime() - 330 * 60_000;
  }
  // Only delegate timestamps with an explicit year and timezone; never infer a year.
  if (!/\b\d{4}\b/.test(cleaned) || !/(?:Z|[+-]\d{2}:?\d{2}|GMT|UTC)$/i.test(cleaned)) return null;
  const timestamp = Date.parse(cleaned);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function formatManualUpdate(value: string) {
  const cleaned = value.replace(/\s*\r?\n+\s*/g, " ").trim();
  const dateOnly = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))));
  }
  const timestamp = timestampValue(cleaned);
  if (timestamp === null) return cleaned;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(timestamp)).replace(/:00(?=\s*[ap]m$)/i, "");
}

export function getLatestManualGMPUpdate(ipos: GMPSourceIPO[]) {
  const candidates = ipos.flatMap((ipo) => {
    const values: string[] = [];
    if (typeof ipo.lastUpdated === "string" && ipo.lastUpdated.trim()) {
      const manualUpdate = ipo.lastUpdated.trim();
      if (timestampValue(manualUpdate) !== null) return [manualUpdate];
    }
    if (Array.isArray(ipo.gmpHistory)) {
      for (const item of ipo.gmpHistory) {
        if (!item || typeof item !== "object") continue;
        const date = (item as { date?: unknown }).date;
        const value = (item as { value?: unknown }).value;
        if (typeof date === "string" && date.trim() && typeof value === "string" && value.trim()) {
          values.push(date.trim());
        }
      }
    }
    return values;
  });

  const latest = candidates
    .map((value, index) => ({ value, index, timestamp: timestampValue(value) }))
    .filter((item): item is { value: string; index: number; timestamp: number } => item.timestamp !== null)
    .sort((left, right) => right.timestamp - left.timestamp || right.index - left.index)[0]?.value;
  return latest ? formatManualUpdate(latest) : "--";
}
