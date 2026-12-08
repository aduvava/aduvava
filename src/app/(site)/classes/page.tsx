import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const metadata = { title: "Lớp học | Educhi" };
export default async function ClassesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?role=student&callbackUrl=/classes");
  if (user.role === "TEACHER" || user.role === "ADMIN") redirect("/teacher?tab=classes");
  const memberships = await prisma.classroomMembership.findMany({ where: { userId: user.id }, orderBy: { requestedAt: "desc" }, select: { status: true, classroom: { select: { id: true, name: true, subject: true, owner: { select: { name: true } } } } } });
  return <div className="mx-auto min-h-screen max-w-6xl px-4 py-8 pb-24">
    <h1 className="text-3xl font-black">Lớp học của tôi</h1><p className="mt-2 text-sm text-slate-600">Mở liên kết mời của giáo viên để gửi yêu cầu tham gia lớp.</p>
    <div className="mt-6 grid gap-4 sm:grid-cols-2">{memberships.map(({ classroom: room, status }) => <Link key={room.id} href={"/classes/" + room.id} className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm"><h2 className="text-xl font-black">{room.name}</h2><p className="mt-2 text-sm text-slate-600">{room.subject} · {room.owner.name || "Giáo viên Educhi"}</p><p className="mt-3 font-bold text-orange-600">{status === "PENDING" ? "Chờ giáo viên duyệt" : "Đã tham gia"}</p></Link>)}</div>
    {!memberships.length && <p className="mt-8 rounded-2xl border border-dashed p-8 text-center text-slate-500">Bạn chưa tham gia lớp học nào.</p>}
  </div>;
}
