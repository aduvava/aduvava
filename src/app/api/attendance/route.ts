import { NextResponse } from "next/server";
import { requireUser, HttpError, handleRouteError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { attendanceDay } from "@/lib/attendance";
import { getAttendance } from "@/lib/attendance-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json(await getAttendance(user.id), { headers });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const allowed = new URL(process.env.NEXTAUTH_URL || request.url).origin;
    if (request.headers.get("origin") !== allowed) throw new HttpError(403, "Invalid request origin");
    const user = await requireUser();
    const now = new Date();
    // The database compound primary key ensures one check-in per user per day,
    // including repeated/concurrent requests. Never trust a client-provided date.
    await prisma.dailyAttendance.createMany({
      data: [{ userId: user.id, day: attendanceDay(now) }],
      skipDuplicates: true,
    });
    return NextResponse.json(await getAttendance(user.id, now), { headers });
  } catch (error) {
    return handleRouteError(error);
  }
}
