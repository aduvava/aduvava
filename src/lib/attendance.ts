// Calendar days are defined by Vietnam time, not by the browser or VPS clock zone.
const DAY_MS = 86_400_000;
export const attendanceDay = (now: Date = new Date()): string =>
  new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
const dayOffset = (day: string, offset: number): string =>
  new Date(Date.parse(day + "T00:00:00Z") + offset * DAY_MS).toISOString().slice(0, 10);

export function attendanceSummary(days: readonly string[], now: Date = new Date()) {
  const today = attendanceDay(now);
  const checked = new Set(days.filter((day) => day <= today));
  const checkedToday = checked.has(today);
  let cursor = checkedToday ? today : dayOffset(today, -1);
  let streak = 0;
  while (checked.has(cursor)) {
    streak += 1;
    cursor = dayOffset(cursor, -1);
  }
  const todayIndex = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  const monday = dayOffset(today, -todayIndex);
  return {
    today, todayIndex, checkedToday, streak,
    week: Array.from({ length: 7 }, (_, index) => {
      const date = dayOffset(monday, index);
      return { date, checked: checked.has(date), future: date > today };
    }),
  };
}

export type AttendanceSummary = ReturnType<typeof attendanceSummary>;
