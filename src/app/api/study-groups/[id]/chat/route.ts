import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { handleRouteError, HttpError, requireUser } from "@/lib/api";
import { readLimitedJson } from "@/lib/limited-json";
import { assertStudyGroupOrigin } from "@/lib/study-groups";
import { displayCommunityMember } from "@/lib/compliance-requests";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const messageSchema = z.object({ message: z.string().trim().min(1).max(500) }).strict();
const deleteSchema = z.object({ id: z.string().min(1).max(120) }).strict();
const headers = { "Cache-Control": "private, no-store" };

async function membership(tx: Prisma.TransactionClient, groupId: string, userId: string) {
  // The row lock serializes chat access with leaving/removing membership.
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "StudyGroupMember" WHERE "groupId" = ${groupId} AND "userId" = ${userId} FOR UPDATE
  `;
  if (!rows.length) throw new HttpError(404, "Không tìm thấy nhóm.");
}

async function history(tx: Prisma.TransactionClient, groupId: string, userId: string) {
  const group = await tx.studyGroup.findUnique({ where: { id: groupId }, select: { ownerId: true } });
  if (!group) throw new HttpError(404, "Không tìm thấy nhóm.");
  const rows = await tx.studyGroupMessage.findMany({
    where: { groupId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 60,
    select: { id: true, userId: true, content: true, createdAt: true, user: { select: { name: true } } },
  });
  return rows.reverse().map((row) => ({
    id: row.id, name: displayCommunityMember(row.user), text: row.content,
    time: row.createdAt.toISOString(), mine: row.userId === userId,
    canDelete: row.userId === userId || group.ownerId === userId,
  }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const messages = await prisma.$transaction(async (tx) => {
      await membership(tx, id, user.id);
      return history(tx, id, user.id);
    });
    return NextResponse.json({ messages }, { headers });
  } catch (error) { return handleRouteError(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertStudyGroupOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const { message } = messageSchema.parse(await readLimitedJson(request, 4096));
    const messages = await prisma.$transaction(async (tx) => {
      // Limit concurrent sends across all groups for the same account.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      await membership(tx, id, user.id);
      const recent = await tx.studyGroupMessage.findFirst({
        where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true },
      });
      if (recent && Date.now() - recent.createdAt.getTime() < 3000) throw new HttpError(429, "Vui lòng đợi 3 giây trước khi gửi tiếp.");
      await tx.studyGroupMessage.create({ data: { groupId: id, userId: user.id, content: message } });
      return history(tx, id, user.id);
    });
    return NextResponse.json({ messages }, { status: 201, headers });
  } catch (error) { return handleRouteError(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertStudyGroupOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const input = deleteSchema.parse(await readLimitedJson(request, 4096));
    const messages = await prisma.$transaction(async (tx) => {
      await membership(tx, id, user.id);
      const group = await tx.studyGroup.findUnique({ where: { id }, select: { ownerId: true } });
      if (!group) throw new HttpError(404, "Không tìm thấy nhóm.");
      const removed = await tx.studyGroupMessage.deleteMany({
        where: { groupId: id, id: input.id, ...(group.ownerId === user.id ? {} : { userId: user.id }) },
      });
      if (!removed.count) throw new HttpError(404, "Không tìm thấy tin nhắn có thể xóa.");
      return history(tx, id, user.id);
    });
    return NextResponse.json({ messages }, { headers });
  } catch (error) { return handleRouteError(error); }
}
