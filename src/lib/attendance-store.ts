import { prisma } from "@/lib/db";
import { attendanceDay, attendanceSummary } from "@/lib/attendance";

export async function getAttendance(userId: string, now: Date = new Date()) {
  const rows = await prisma.dailyAttendance.findMany({
    where: { userId, day: { lte: attendanceDay(now) } },
    select: { day: true },
  });
  return attendanceSummary(rows.map((row) => row.day), now);
}
