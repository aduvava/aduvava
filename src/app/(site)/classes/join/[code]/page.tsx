import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validClassroomInvite } from "@/lib/classroom-policy";
import { ClassroomAction } from "@/components/classroom-controls";

export const metadata = { title: "Lời mời vào lớp | Educhi", robots: { index: false, follow: false } };
export default async function JoinClassroomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!validClassroomInvite(code)) notFound();
  const path = "/classes/join/" + code;
  const user = await getCurrentUser();
  if (!user) redirect("/login?role=student&callbackUrl=" + encodeURIComponent(path));
  const room = await prisma.teacherClassroom.findUnique({ where: { inviteCode: code }, select: { id: true, name: true, subject: true, ownerId: true, owner: { select: { name: true } }, members: { where: { userId: user.id }, select: { status: true } } } });
  if (!room) notFound();
  if (room.ownerId === user.id || room.members.length) redirect("/classes/" + room.id);
  return <div className="mx-auto max-w-lg px-4 py-12"><section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm"><p className="text-xs font-black uppercase text-orange-600">Lời mời vào lớp</p><h1 className="mt-3 text-2xl font-black">{room.name}</h1><p className="mt-2 text-slate-600">{room.subject} · {room.owner.name || "Giáo viên Educhi"}</p><p className="my-5 text-sm text-slate-600">Giáo viên sẽ duyệt yêu cầu của bạn. Khi tham gia, giáo viên có thể xem điểm các bài được giao trong lớp kể từ khi bạn được duyệt. Các bài luyện riêng không được chia sẻ.</p>{user.role === "STUDENT" ? <ClassroomAction label="Gửi yêu cầu tham gia" payload={{ action: "join", code }} destination="class" /> : <Link className="font-bold text-orange-600" href={"/auth/select-role?role=student&callbackUrl=" + encodeURIComponent(path)}>Chuyển sang chế độ học sinh</Link>}</section></div>;
}
