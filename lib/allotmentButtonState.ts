import { getRegistrarLink } from "@/lib/registrarLinks";

export type AllotmentButtonIPO = {
  status?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  allotmentDate?: string;
  registrar?: string;
  growwIPOUrl?: string;
};

export type IPOStatus = "UPCOMING" | "OPEN" | "CLOSED" | "LISTED";

export type AllotmentButtonState =
  | { kind: "hidden" }
  | { kind: "soon" }
  | { kind: "available"; url: string };

export type HomeTableCTAState =
  | { kind: "hidden" }
  | { kind: "soon" }
  | { kind: "apply"; url?: string }
  | { kind: "apply-soon" }
  | { kind: "status"; url?: string };

const monthIndexes: Record<string, number> = {
  JAN: 0,
  FEB: 1,
  MAR: 2,
  APR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AUG: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DEC: 11,
};

export function parseIPODate(value?: string): Date | null {
  const input = value?.trim().toUpperCase();
  if (!input) return null;

  const isoMatch = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/);
  const numericMatch = input.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const textMatch = input.match(/^(\d{1,2})[\s/-]+([A-Z]{3,9})[\s,/-]+(\d{4})$/);
  const shortTextMatch = input.match(/^(\d{1,2})\s+([A-Z]{3})$/);

  let year: number;
  let month: number;
  let day: number;

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]) - 1;
    day = Number(isoMatch[3]);
  } else if (numericMatch) {
    year = Number(numericMatch[3]);
    month = Number(numericMatch[2]) - 1;
    day = Number(numericMatch[1]);
  } else if (textMatch && monthIndexes[textMatch[2].slice(0, 3)] !== undefined) {
    year = Number(textMatch[3]);
    month = monthIndexes[textMatch[2].slice(0, 3)];
    day = Number(textMatch[1]);
  } else if (shortTextMatch && monthIndexes[shortTextMatch[2]] !== undefined) {
    year = new Date().getFullYear();
    month = monthIndexes[shortTextMatch[2]];
    day = Number(shortTextMatch[1]);
  } else {
    return null;
  }

  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  date.setHours(0, 0, 0, 0);

  return date;
}

export function getIPOStatus(
  ipo: Pick<AllotmentButtonIPO, "status" | "openDate" | "closeDate" | "listingDate">,
  currentDate?: Date,
): IPOStatus {
  const today = currentDate ? new Date(currentDate) : getIndiaCalendarDate();
  today.setHours(0, 0, 0, 0);
  const openDate = parseIPODate(ipo.openDate);
  const closeDate = parseIPODate(ipo.closeDate);
  const listingDate = parseIPODate(ipo.listingDate);

  if (listingDate && today >= listingDate) return "LISTED";
  if (closeDate && today > closeDate) return "CLOSED";
  if (openDate && today < openDate) return "UPCOMING";
  if (openDate && closeDate && today >= openDate && today <= closeDate) return "OPEN";

  const storedStatus = ipo.status?.trim().toUpperCase();
  if (storedStatus === "UPCOMING" || storedStatus === "OPEN" || storedStatus === "CLOSED" || storedStatus === "LISTED") {
    return storedStatus;
  }

  return "UPCOMING";
}

function getIndiaCalendarDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return new Date(Number(values.year), Number(values.month) - 1, Number(values.day));
}

export function isUpcomingIPO(
  ipo: Pick<AllotmentButtonIPO, "status" | "openDate" | "closeDate" | "listingDate">,
  currentDate = new Date(),
) {
  return getIPOStatus(ipo, currentDate) === "UPCOMING";
}

function todayAtMidnight() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

export function getAllotmentButtonState(
  ipo: AllotmentButtonIPO
): AllotmentButtonState {
  const today = todayAtMidnight();
  const closeDate = parseIPODate(ipo.closeDate);

  if (!closeDate || today < closeDate) {
    return { kind: "hidden" };
  }

  const allotmentDate = parseIPODate(ipo.allotmentDate);

  if (!allotmentDate || today < allotmentDate) {
    return { kind: "soon" };
  }

  const registrarUrl = ipo.registrar?.trim()
    ? getRegistrarLink(ipo.registrar)
    : "#";

  return registrarUrl === "#"
    ? { kind: "soon" }
    : { kind: "available", url: registrarUrl };
}

export function getHomeTableCTAState(
  ipo: AllotmentButtonIPO,
  currentDate?: Date,
): HomeTableCTAState {
  const today = currentDate ? new Date(currentDate) : todayAtMidnight();
  today.setHours(0, 0, 0, 0);
  const openDate = parseIPODate(ipo.openDate);
  const closeDate = parseIPODate(ipo.closeDate);

  if (openDate && today < openDate) {
    return { kind: "apply-soon" };
  }

  if (openDate && closeDate && today >= openDate && today <= closeDate) {
    const growwIPOUrl = ipo.growwIPOUrl?.trim();

    return { kind: "apply", url: growwIPOUrl || undefined };
  }

  if (closeDate && today > closeDate) {
    const allotmentDate = parseIPODate(ipo.allotmentDate);

    if (!allotmentDate || today < allotmentDate) {
      return { kind: "soon" };
    }

    const registrarUrl = ipo.registrar?.trim()
      ? getRegistrarLink(ipo.registrar)
      : undefined;

    return {
      kind: "status",
      url: registrarUrl === "#" ? undefined : registrarUrl,
    };
  }

  return { kind: "hidden" };
}
