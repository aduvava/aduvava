import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleRouteError, HttpError, requireUser } from "@/lib/api";
import { readLimitedJson } from "@/lib/limited-json";
import { rateLimitOperation } from "@/lib/security-throttle";
import { assertStudyGroupOrigin } from "@/lib/study-groups";
import { communityReportOptions, optionLabel } from "@/lib/compliance-requests";

const schema = z.object({
  messageId: z.string().min(1).max(120),
  reason: z.enum(["PRIVACY", "BULLYING", "CHILD_SAFETY", "COPYRIGHT", "SPAM", "OTHER"]),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertStudyGroupOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const input = schema.parse(await readLimitedJson(request, 4096));
    const label = optionLabel(communityReportOptions, input.reason);
    if (!label) throw new HttpError(400, "Lý do không hợp lệ.");
    await rateLimitOperation(prisma, "community-report", user.id, request.headers);
    const record = await prisma.$transaction(async (tx) => {
      const members = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "StudyGroupMember" WHERE "groupId" = ${id} AND "userId" = ${user.id} FOR UPDATE
      `;
      if (!members.length) throw new HttpError(404, "Không tìm thấy nhóm.");
      const target = await tx.studyGroupMessage.findFirst({
        where: { id: input.messageId, groupId: id }, select: { id: true, content: true },
      });
      if (!target) throw new HttpError(404, "Không tìm thấy tin nhắn.");
      const prefix = "Mã tin nhắn: " + target.id + "\n";
      const previous = await tx.leadMessage.findFirst({
        where: { userId: user.id, source: "group-chat-report", status: { in: ["OPEN", "IN_REVIEW"] }, message: { startsWith: prefix } },
        select: { id: true },
      });
      if (previous) return { id: previous.id, created: false };
      const report = await tx.leadMessage.create({
        data: {
          name: user.name || "Thành viên Educhi", email: user.email, userId: user.id,
          source: "group-chat-report",
          message: prefix + "Mã nhóm: " + id + "\nLý do: " + label + "\nTin nhắn bị báo cáo: " + target.content,
        }, select: { id: true },
      });
      return { id: report.id, created: true };
    });
    if (record.created) {
      try {
        const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
        if (admins.length) await prisma.notification.createMany({ data: admins.map((admin) => ({
          userId: admin.id, title: "Báo cáo chat nhóm", message: "Một tin nhắn nhóm cần được kiểm tra.", href: "/admin/requests",
        })) });
      } catch { console.warn("Group chat moderation notification failed"); }
    }
    return NextResponse.json({ message: "Đã tiếp nhận báo cáo.", reportId: record.id }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return handleRouteError(error); }
}
