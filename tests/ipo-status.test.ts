import assert from "node:assert/strict";
import test from "node:test";
import { getIPOStatus, isUpcomingIPO, parseIPODate } from "../lib/allotmentButtonState";

const today = new Date(2026, 7, 22, 12);

test("IPO status is UPCOMING before the open date", () => {
  assert.equal(
    getIPOStatus({ openDate: "23 Aug 2026", closeDate: "25 Aug 2026", listingDate: "28 Aug 2026" }, today),
    "UPCOMING",
  );
});

test("IPO status is OPEN throughout the inclusive open period", () => {
  assert.equal(
    getIPOStatus({ openDate: "22/08/2026", closeDate: "24/08/2026", listingDate: "28/08/2026" }, today),
    "OPEN",
  );
});

test("IPO status is CLOSED after close and before listing", () => {
  assert.equal(
    getIPOStatus({ openDate: "2026-08-18", closeDate: "2026-08-21", listingDate: "2026-08-24" }, today),
    "CLOSED",
  );
});

test("IPO status is LISTED on and after the listing date", () => {
  assert.equal(
    getIPOStatus({ openDate: "18 Aug 2026", closeDate: "20 Aug 2026", listingDate: "22 Aug 2026" }, today),
    "LISTED",
  );
});

test("Indian date formats are parsed as calendar dates", () => {
  const parsed = parseIPODate("22 Aug 2026");
  assert.ok(parsed);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 7);
  assert.equal(parsed.getDate(), 22);
});

test("stored status is normalized only when dates cannot determine the stage", () => {
  assert.equal(getIPOStatus({ status: " upcoming " }, today), "UPCOMING");
  assert.equal(
    getIPOStatus({ status: "UPCOMING", openDate: "18 Aug 2026", closeDate: "20 Aug 2026" }, today),
    "CLOSED",
  );
});

test("future open date takes precedence over a stale stored OPEN status", () => {
  assert.equal(
    getIPOStatus({ status: "OPEN", openDate: "23 Aug 2026", closeDate: "25 Aug 2026" }, today),
    "UPCOMING",
  );
});

test("upcoming selection includes every future IPO despite missing optional display data", () => {
  const records = [
    { name: "One", status: "UPCOMING", openDate: "23 Aug 2026", closeDate: "25 Aug 2026" },
    { name: "Two", status: "upcoming", openDate: "24 Aug 2026", closeDate: "26 Aug 2026", gmp: undefined },
    { name: "Three", status: "OPEN", openDate: "25 Aug 2026", closeDate: "27 Aug 2026", subscription: undefined },
    { name: "Four", status: " UPCOMING ", openDate: "26 Aug 2026", closeDate: "28 Aug 2026", listingDate: undefined },
    { name: "Already open", status: "UPCOMING", openDate: "22 Aug 2026", closeDate: "24 Aug 2026" },
  ];

  assert.deepEqual(
    records.filter((ipo) => isUpcomingIPO(ipo, today)).map((ipo) => ipo.name),
    ["One", "Two", "Three", "Four"],
  );
});
