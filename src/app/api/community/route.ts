import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser, requireAdmin, HttpError, handleRouteError } from "@/lib/api";
import { displayCommunityMember, initialsOfDisplayName } from "@/lib/compliance-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const allowed = process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).origin : new URL(request.url).origin;
  if (!origin || origin !== allowed) throw new HttpError(403, "Invalid request origin");
}

async function history() {
  const rows = (await prisma.communityMessage.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 60,
  })).reverse();
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((row) => row.userId))] } },
    select: { id: true, name: true, role: true },
  });
  const names = new Map(users.map((user) => [user.id, { name: displayCommunityMember(user), role: user.role }]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return rows.map((row) => ({
    id: row.id,
    name: names.get(row.userId)?.name || "Thành viên Educhi",
    initials: initialsOfDisplayName(names.get(row.userId)?.name || "ED"),
    text: row.content,
    time: row.createdAt.toISOString(),
    color: "bg-orange-100 text-orange-600",
    replyTo: row.replyToId && byId.has(row.replyToId) ? {
      name: names.get(byId.get(row.replyToId)!.userId)?.name || "Thành viên Educhi",
      text: byId.get(row.replyToId)!.content,
    } : undefined,

  }));
}

const replyTitle = "Có người trả lời bạn trong cộng đồng";
const replyNotice = "Bạn có phản hồi mới trong mục Giao lưu học tập.";
const communityHref = "/#cong-dong";

// Do not include user-generated content or student identities in email.
// A verified sender domain and API key must be configured server-side.
async function notifyCommunityReply(recipientId: string, senderId: string, messageId: string) {
  if (recipientId === senderId) return;
  try {
    const recipient = await prisma.$transaction(async (tx) => {
      // Serialize notification decisions for this recipient across app instances.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${recipientId} FOR UPDATE`;
      if (!locked.length) return null;
      const user = await tx.user.findUnique({
        where: { id: recipientId },
        select: { email: true, emailVerified: true, accounts: { where: { provider: "google" }, select: { id: true }, take: 1 } },
      });
      if (!user) return null;
      const now = Date.now();
      const recent = await tx.notification.count({
        where: { userId: recipientId, title: replyTitle, createdAt: { gte: new Date(now - 15 * 60_000) } },
      });
      const daily = await tx.notification.count({
        where: { userId: recipientId, title: replyTitle, createdAt: { gte: new Date(now - 24 * 60 * 60_000) } },
      });
      await tx.notification.create({
        data: { userId: recipientId, title: replyTitle, message: replyNotice, href: communityHref },
      });
      // Password registration alone does not verify ownership of an email address.
      return !recent && daily < 5 && (user.emailVerified || user.accounts.length > 0) ? user.email : null;
    });
    const key = process.env.EDUCHI_REPLY_EMAIL_API_KEY?.trim();
    const from = process.env.EDUCHI_REPLY_EMAIL_FROM?.trim();
    if (!recipient || !key || !from) return;
    const url = new URL(communityHref, process.env.NEXTAUTH_URL || "https://educhi.xyz");
    if (url.protocol !== "https:") return;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `community-reply-${messageId}` },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: "Educhi: Bạn có phản hồi mới",
        text: `Chào bạn! Một thành viên đã trả lời tin nhắn của bạn trong cộng đồng Educhi.\n\nMở Educhi để xem phản hồi: ${url.href}\n\nVì lý do riêng tư, nội dung cuộc trò chuyện không được gửi kèm email.`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.warn("Community reply email rejected", response.status);
  } catch {
    // A notification/provider outage must not make a saved message look unsent.
    console.warn("Community reply notification could not be delivered");
  }
}

export async function GET() {
  try {
    await requireUser();
    return NextResponse.json({ messages: await history() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return handleRouteError(error); }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 500) throw new HttpError(400, "Tin nhắn phải có từ 1 đến 500 ký tự.");
    const recent = await prisma.communityMessage.findFirst({
      where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true },
    });
    if (recent && Date.now() - recent.createdAt.getTime() < 3000) throw new HttpError(429, "Vui lòng đợi 3 giây trước khi gửi tiếp.");
    const replyToId = typeof body.replyToId === "string" ? body.replyToId : null;
    const reply = replyToId ? await prisma.communityMessage.findUnique({ where: { id: replyToId }, select: { id: true, userId: true } }) : null;
    const saved = await prisma.communityMessage.create({ data: { userId: user.id, content: message, replyToId: reply?.id || null } });
    if (reply) await notifyCommunityReply(reply.userId, user.id, saved.id);
    return NextResponse.json({ messages: await history() }, { status: 201 });
  } catch (error) { return handleRouteError(error); }
}

export async function DELETE(request: Request) {
  try {
    checkOrigin(request);
    await requireAdmin();

    const body = await request.json().catch(() => ({}));
    if (typeof body.id !== "string") throw new HttpError(400, "Thiếu mã tin nhắn.");
    await prisma.communityMessage.delete({ where: { id: body.id } });
    return NextResponse.json({ messages: await history() });
  } catch (error) { return handleRouteError(error); }
}
