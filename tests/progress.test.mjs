import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, calendarFor, progressOf, waitingOn } from "../sites/desk/js/progress.js";

test("a real case moves from nothing sent, to waiting, to corrected with a re-check date", () => {
  assert.deepEqual(progressOf(undefined, "2027-01-05"), { stage: "todo" });
  assert.deepEqual(progressOf({ sentOn: "2027-01-05" }, "2027-01-20"), { stage: "sent", since: "2027-01-05", chaseOn: "2027-02-04", due: false });
  assert.equal(progressOf({ sentOn: "2027-01-05" }, "2027-02-04").due, true);
  assert.deepEqual(progressOf({ sentOn: "2027-01-05", correctedOn: "2027-01-28" }, "2027-02-01"), { stage: "corrected", since: "2027-01-28", recheckOn: "2027-02-27", due: false });
  assert.equal(progressOf({ correctedOn: "2027-01-28" }, "2027-03-01").due, true);
});

test("a re-check ends one of two ways: the correction held, or the record went back", () => {
  assert.deepEqual(progressOf({ correctedOn: "2027-01-28", heldOn: "2027-03-01" }, "2027-06-01"), { stage: "held", since: "2027-01-28", heldOn: "2027-03-01" });
  assert.deepEqual(progressOf({ wentBackOn: "2027-03-01" }, "2027-03-02"), { stage: "todo", wentBackOn: "2027-03-01" });
  // Corrected a second time after going back: the old "held" date no longer counts.
  assert.equal(progressOf({ correctedOn: "2027-04-01", heldOn: "2027-03-01" }, "2027-04-02").stage, "corrected");
});

test("dates cross a month and a year end", () => {
  assert.equal(addDays("2026-12-25", 30), "2027-01-24");
});

test("an organisation waits on the ones that must be corrected first", () => {
  const bureau = { id: "experian", needs_first: ["ssa"] };
  assert.deepEqual(waitingOn(bureau, {}), ["ssa"]);
  assert.deepEqual(waitingOn(bureau, { ssa: { sentOn: "2027-01-05" } }), ["ssa"]);
  assert.deepEqual(waitingOn(bureau, { ssa: { correctedOn: "2027-01-28" } }), []);
});

test("the reminder is a calendar file with the day and the escaped text", () => {
  const file = calendarFor("Check Experian again", "2027-02-27", "Ask for your report; look for a deceased notice, again.");
  assert.match(file, /^BEGIN:VCALENDAR\r\n/);
  assert.match(file, /DTSTART;VALUE=DATE:20270227\r\n/);
  assert.match(file, /DESCRIPTION:Ask for your report\\; look for a deceased notice\\, again\.\r\n/);
  assert.match(file, /END:VCALENDAR\r\n$/);
});
