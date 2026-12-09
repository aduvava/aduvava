import { prisma } from "@/lib/db";
import { requireUser, HttpError, handleRouteError } from "@/lib/api";
import { hasActiveSubscription } from "@/lib/access";
import { canManageClassroom } from "@/lib/classroom-policy";
import { classroomCsv } from "@/lib/classroom-csv";

type Grade = { name: string | null; email: string; title: string; score: number; maxScore: number; submittedAt: Date | null; durationSeconds: number; mode: string };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const examId = new URL(request.url).searchParams.get("examId");
    if (!examId || examId.length > 128 || id.length > 128) throw new HttpError(400, "Đề thi không hợp lệ.");
    const room = await prisma.teacherClassroom.findFirst({ where: { id, ownerId: user.id }, select: { ownerId: true } });
    if (!room || !canManageClassroom(user, room.ownerId)) throw new HttpError(404, "Không tìm thấy lớp.");
    if (!(await hasActiveSubscription(user.id))) throw new HttpError(403, "Nâng cấp VIP Giáo viên để xuất bảng điểm.");
    const assignment = await prisma.classroomAssignment.findFirst({ where: { classroomId: id, examId, exam: { ownerId: user.id } }, select: { id: true } });
    if (!assignment) throw new HttpError(404, "Đề chưa được giao cho lớp này.");

    // Select the latest submitted attempt for each current, approved student,
    // from the same score window used in classroom details. No unrelated exams.
    const grades = await prisma.$queryRaw<Grade[]>`
      SELECT DISTINCT ON (a."userId") u."name", u."email", e."title", a."score", a."maxScore", a."submittedAt", a."durationSeconds", a."mode"
      FROM "ClassroomAssignment" ca
      JOIN "TeacherClassroom" c ON c."id" = ca."classroomId"
      JOIN "ClassroomMembership" m ON m."classroomId" = c."id"
      JOIN "User" u ON u."id" = m."userId"
      JOIN "Exam" e ON e."id" = ca."examId" AND e."ownerId" = c."ownerId"
      JOIN "Attempt" a ON a."examId" = e."id" AND a."userId" = m."userId"
      WHERE c."id" = ${id} AND c."ownerId" = ${user.id} AND ca."examId" = ${examId}
        AND m."status" = 'APPROVED' AND m."approvedAt" IS NOT NULL
        AND a."status" = 'SUBMITTED'
        AND a."mode" = 'MOCK'
        AND a."startedAt" >= GREATEST(m."approvedAt", ca."assignedAt")
      ORDER BY a."userId", a."submittedAt" DESC NULLS LAST, a."id" DESC
    `;
    const rows: (string | number | null)[][] = [
      ["Họ tên", "Email", "Đề thi", "Điểm thực tế", "Điểm tối đa", "Điểm /10", "Nộp lúc (giờ Việt Nam)", "Thời gian (giây)", "Chế độ"],
      ...grades.map(g => [
        g.name || "Học sinh", g.email, g.title, Number(g.score.toFixed(2)), Number(g.maxScore.toFixed(2)),
        g.maxScore > 0 ? Number((g.score / g.maxScore * 10).toFixed(2)) : null,
        g.submittedAt?.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) ?? "",
        g.durationSeconds, g.mode === "PRACTICE" ? "Luyện tập" : "Thi thử",
      ]),
    ];
    return new Response(classroomCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="educhi-bang-diem.csv"', "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return handleRouteError(error);
  }
}
