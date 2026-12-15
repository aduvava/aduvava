import { test } from "node:test";
import assert from "node:assert/strict";
import { attendanceDay, attendanceSummary } from "../src/lib/attendance";

const now = new Date("2026-12-15T05:00:00Z");

test("Vietnam midnight determines the day", () => {
  assert.equal(attendanceDay(new Date("2026-12-14T16:59:59Z")), "2026-12-14");
  assert.equal(attendanceDay(new Date("2026-12-14T17:00:00Z")), "2026-12-15");
});

test("empty attendance starts at zero and ignores future dates", () => {
  const value = attendanceSummary(["2026-12-16"], now);
  assert.equal(value.streak, 0);
  assert.equal(value.checkedToday, false);
  assert.equal(value.todayIndex, 1);
  assert.equal(value.week[2].future, true);
  assert.equal(value.week[2].checked, false);
});

test("yesterday's streak is retained until the current day ends", () => {
  const value = attendanceSummary(["2026-12-13", "2026-12-14"], now);
  assert.equal(value.streak, 2);
  assert.equal(value.checkedToday, false);
  assert.equal(value.week[0].checked, true);
});

test("duplicates never extend a streak; missed days reset it", () => {
  assert.equal(attendanceSummary(["2026-12-13", "2026-12-15", "2026-12-15"], now).streak, 1);
  assert.equal(attendanceSummary(["2026-12-13"], now).streak, 0);
  assert.equal(attendanceSummary(["2026-12-13", "2026-12-14", "2026-12-15"], now).streak, 3);
});

test("week and streak cross month/year boundaries", () => {
  const value = attendanceSummary(["2026-12-30", "2026-12-31", "2027-01-01"], new Date("2027-01-01T02:00:00Z"));
  assert.equal(value.streak, 3);
  assert.equal(value.todayIndex, 4);
  assert.equal(value.week[0].date, "2026-12-28");
  assert.equal(value.week[4].checked, true);
});
