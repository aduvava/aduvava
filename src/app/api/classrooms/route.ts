
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser, HttpError, handleRouteError, jsonOk } from "@/lib/api";
import { readLimitedJson } from "@/lib/limited-json";
import { assertStudyGroupOrigin } from "@/lib/study-groups";
import { rateLimitOperation } from "@/lib/security-throttle";
import { canManageClassroom, validClassroomInvite, canApproveClassroomStudent, VIP_CLASSROOM_STUDENT_LIMIT } from "@/lib/classroom-policy";
import { hasActiveSubscription } from "@/lib/access";

const id = z.string().min(1).max(128);
const payload = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(2).max(100), subject: z.string().trim().min(1).max(80), description: z.string().trim().max(500) }).strict(),
  z.object({ action: z.literal("join"), code: z.string().trim().toLowerCase().refine(validClassroomInvite) }).strict(),
  z.object({ action: z.enum(["approve", "remove"]), classroomId: id, memberId: id }).strict(),
  z.object({ action: z.enum(["assign", "unassign"]), classroomId: id, examId: id }).strict(),
  z.object({ action: z.literal("leave"), classroomId: id }).strict(),
]);

export async function POST(request: Request) {
  try {
    assertStudyGroupOrigin(request);
    const user = await requireUser();
    const data = payload.parse(await readLimitedJson(request, 4096));
    await rateLimitOperation(prisma, data.action === "create" ? "classroom-create" : data.action === "join" ? "classroom-join" : "classroom-manage", user.id, request.headers);
    const result = await prisma.$transaction(async tx => {
      // Serialize per-account creation/join limits and per-class membership mutations.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      if (data.action === "create") {
        if (user.role !== "TEACHER" && user.role !== "ADMIN") throw new HttpError(403, "Chỉ giáo viên mới được tạo lớp.");
        if (await tx.teacherClassroom.count({ where: { ownerId: user.id } }) >= 100) throw new HttpError(400, "Bạn đã đạt giới hạn 100 lớp.");
        const room = await tx.teacherClassroom.create({ data: { ownerId: user.id, name: data.name, subject: data.subject, description: data.description, inviteCode: randomBytes(24).toString("hex") }, select: { id: true } });
        return { id: room.id };
      }
      if (data.action === "join") {
        if (user.role !== "STUDENT") throw new HttpError(403, "Hãy chuyển sang chế độ học sinh để tham gia.");
        const room = await tx.teacherClassroom.findUnique({ where: { inviteCode: data.code }, select: { id: true, ownerId: true } });
        if (!room) throw new HttpError(404, "Liên kết mời không hợp lệ.");
        if (room.ownerId === user.id) throw new HttpError(400, "Bạn là người tạo lớp này.");
        await tx.$queryRaw`SELECT "id" FROM "TeacherClassroom" WHERE "id" = ${room.id} FOR UPDATE`;
        const previous = await tx.classroomMembership.findUnique({ where: { classroomId_userId: { classroomId: room.id, userId: user.id } } });
        if (previous) return { id: room.id };
        if (await tx.classroomMembership.count({ where: { userId: user.id } }) >= 100) throw new HttpError(400, "Bạn đã đạt giới hạn 100 lớp.");
        if (await tx.classroomMembership.count({ where: { classroomId: room.id } }) >= VIP_CLASSROOM_STUDENT_LIMIT) throw new HttpError(400, "Lớp đã đủ 500 thành viên và yêu cầu.");
        await tx.classroomMembership.create({ data: { classroomId: room.id, userId: user.id } });
        return { id: room.id };
      }
      const room = await tx.teacherClassroom.findUnique({ where: { id: data.classroomId }, select: { id: true, ownerId: true } });
      if (!room) throw new HttpError(404, "Không tìm thấy lớp.");
      await tx.$queryRaw`SELECT "id" FROM "TeacherClassroom" WHERE "id" = ${room.id} FOR UPDATE`;
      if (data.action === "leave") {
        await tx.classroomMembership.deleteMany({ where: { classroomId: room.id, userId: user.id } });
        return { id: room.id };
      }
      if (!canManageClassroom(user, room.ownerId)) throw new HttpError(404, "Không tìm thấy lớp.");
      if (data.action === "approve") {
        const pendingMember = await tx.classroomMembership.findFirst({ where: { id: data.memberId, classroomId: room.id, status: "PENDING" }, select: { id: true } });
        if (!pendingMember) return { id: room.id };
        // The classroom row is already locked above; parallel approvals cannot bypass the cap.
        const approvedCount = await tx.classroomMembership.count({ where: { classroomId: room.id, status: "APPROVED" } });
        const hasVip = await hasActiveSubscription(room.ownerId, tx);
        if (!canApproveClassroomStudent(approvedCount, hasVip)) {
          throw new HttpError(403, hasVip ? "Lớp đã đạt giới hạn 500 học sinh." : "Gói miễn phí chỉ cho phép 5 học sinh mỗi lớp. Hãy nâng cấp VIP để duyệt thêm học sinh.");
        }
        await tx.classroomMembership.updateMany({ where: { id: data.memberId, classroomId: room.id, status: "PENDING" }, data: { status: "APPROVED", approvedAt: new Date() } });
      } else if (data.action === "remove") {
        await tx.classroomMembership.deleteMany({ where: { id: data.memberId, classroomId: room.id } });
      } else if (data.action === "assign") {
        const exam = await tx.exam.findFirst({ where: { id: data.examId, ownerId: user.id, isPublished: true }, select: { id: true } });
        if (!exam) throw new HttpError(404, "Chỉ có thể giao đề đã xuất bản của bạn.");
        if (await tx.classroomAssignment.count({ where: { classroomId: room.id } }) >= 200) throw new HttpError(400, "Lớp đã đạt giới hạn 200 đề.");
        await tx.classroomAssignment.upsert({ where: { classroomId_examId: { classroomId: room.id, examId: exam.id } }, update: {}, create: { classroomId: room.id, examId: exam.id } });
      } else if (data.action === "unassign") {
        await tx.classroomAssignment.deleteMany({ where: { classroomId: room.id, examId: data.examId } });
      }
      return { id: room.id };
    }, { timeout: 10000 });
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
