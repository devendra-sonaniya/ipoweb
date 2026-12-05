import {
  getIPOStatus,
  parseIPODate,
  type AllotmentButtonIPO,
  type IPOStatus,
} from "@/lib/allotmentButtonState";

export type CurrentGMPIPO = AllotmentButtonIPO & {
  name: string;
};

export type CurrentGMPEntry<T extends CurrentGMPIPO> = {
  ipo: T;
  status: Exclude<IPOStatus, "LISTED">;
};

const STATUS_PRIORITY: Record<Exclude<IPOStatus, "LISTED">, number> = {
  OPEN: 0,
  UPCOMING: 1,
  CLOSED: 2,
};

// When listingDate is missing, keep a closed IPO current only briefly instead
// of allowing an incomplete historical record to remain on the live table.
const CLOSED_WITHOUT_LISTING_WINDOW_DAYS = 30;

function startOfDay(value: Date) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function isCurrentClosedIPO(ipo: CurrentGMPIPO, today: Date) {
  const listingDate = parseIPODate(ipo.listingDate);
  if (listingDate) return today < listingDate;

  const closeDate = parseIPODate(ipo.closeDate);
  if (!closeDate) return true;

  const ageInDays = (today.getTime() - closeDate.getTime()) / 86_400_000;
  return ageInDays <= CLOSED_WITHOUT_LISTING_WINDOW_DAYS;
}

function relevantDate(entry: CurrentGMPEntry<CurrentGMPIPO>) {
  if (entry.status === "OPEN") {
    return parseIPODate(entry.ipo.closeDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  }
  if (entry.status === "UPCOMING") {
    return parseIPODate(entry.ipo.openDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  }

  const listingDate = parseIPODate(entry.ipo.listingDate);
  if (listingDate) return listingDate.getTime();

  // Most recently closed first when there is no known listing date.
  return -(parseIPODate(entry.ipo.closeDate)?.getTime() ?? 0);
}

export function selectCurrentGMPIPOs<T extends CurrentGMPIPO>(
  ipos: T[],
  currentDate = new Date(),
): CurrentGMPEntry<T>[] {
  const today = startOfDay(currentDate);

  return ipos
    .map((ipo) => ({ ipo, status: getIPOStatus(ipo, today) }))
    .filter(
      (entry): entry is CurrentGMPEntry<T> =>
        entry.status !== "LISTED" &&
        (entry.status !== "CLOSED" || isCurrentClosedIPO(entry.ipo, today)),
    )
    .sort((left, right) => {
      const priority = STATUS_PRIORITY[left.status] - STATUS_PRIORITY[right.status];
      if (priority !== 0) return priority;

      const dateOrder = relevantDate(left) - relevantDate(right);
      if (dateOrder !== 0) return dateOrder;

      return left.ipo.name.localeCompare(right.ipo.name);
    });
}
