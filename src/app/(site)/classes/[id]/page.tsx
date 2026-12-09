import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManageClassroom, classroomScoreStart, classroomStudentLimit, canApproveClassroomStudent } from "@/lib/classroom-policy";
import { hasActiveSubscription } from "@/lib/access";
import { AssignClassExam, ClassroomAction, CopyClassInvite } from "@/components/classroom-controls";

export const metadata = { title: "Chi tiết lớp học | Educhi", robots: { index: false, follow: false } };
const panel = "rounded-2xl border border-orange-100 bg-white p-4 shadow-sm sm:p-6";
const date = (value: Date) => value.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function ClassroomDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ student?: string; page?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=" + encodeURIComponent("/classes/" + id));
  const room = await prisma.teacherClassroom.findFirst({
    where: { id, OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
    select: { id: true, name: true, subject: true, description: true, ownerId: true, inviteCode: true, owner: { select: { name: true } }, members: { where: { userId: user.id }, select: { status: true, approvedAt: true } } },
  });
  if (!room) notFound();
  const manager = canManageClassroom(user, room.ownerId);
  const membership = room.members[0];
  if (!manager && !membership) notFound();
  const approved = membership?.status === "APPROVED";
  const assignments = manager || approved ? await prisma.classroomAssignment.findMany({
    where: { classroomId: id, exam: { ownerId: room.ownerId, ...(manager ? {} : { isPublished: true }) } },
    orderBy: { assignedAt: "desc" }, select: { examId: true, assignedAt: true, exam: { select: { title: true, isPublished: true } } },
  }) : [];
  const members = manager ? await prisma.classroomMembership.findMany({
    where: { classroomId: id, classroom: { ownerId: user.id } }, orderBy: { requestedAt: "desc" },
    select: { id: true, userId: true, status: true, approvedAt: true, user: { select: { name: true, email: true } } },
  }) : [];
  const selected = members.find(member => member.id === query.student && member.status === "APPROVED" && member.approvedAt);
  const scoreUser = manager ? selected?.userId : approved ? user.id : undefined;
  const scoreSince = manager ? selected?.approvedAt : membership?.approvedAt;
  const page = Math.min(10000, Math.max(1, Number.parseInt(query.page || "1", 10) || 1));
  const attempts = scoreUser && scoreSince && assignments.length ? await prisma.attempt.findMany({
    where: { userId: scoreUser, status: "SUBMITTED", mode: "MOCK", exam: { ownerId: room.ownerId, classroomAssignments: { some: { classroomId: id, classroom: { members: { some: { userId: scoreUser, status: "APPROVED", approvedAt: scoreSince } } } } } }, OR: assignments.map(a => ({ examId: a.examId, startedAt: { gte: classroomScoreStart(scoreSince, a.assignedAt) } })) },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }], skip: (page - 1) * 50, take: 51,
    select: { id: true, score: true, maxScore: true, submittedAt: true, durationSeconds: true, mode: true, exam: { select: { title: true } } },
  }) : [];
  const assigned = new Set(assignments.map(a => a.examId));
  const available = manager ? await prisma.exam.findMany({ where: { ownerId: user.id, isPublished: true, id: { notIn: [...assigned] } }, select: { id: true, title: true }, orderBy: { createdAt: "desc" }, take: 500 }) : [];
  const pending = members.filter(m => m.status === "PENDING");
  const students = members.filter(m => m.status === "APPROVED");
  const hasVip = manager ? await hasActiveSubscription(room.ownerId) : false;
  const studentLimit = classroomStudentLimit(hasVip);
  const canApprove = canApproveClassroomStudent(students.length, hasVip);
  const pageLink = (n: number) => "/classes/" + id + "?" + new URLSearchParams({ ...(selected ? { student: selected.id } : {}), page: String(n) }).toString() + "#scores";
  return <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 pb-28">
    <Link href={manager ? "/teacher?tab=classes" : "/classes"} className="text-sm font-bold text-orange-600">← Lớp học</Link>
    <header className={panel}><p className="text-xs font-bold uppercase text-orange-600">{room.subject}</p><h1 className="mt-2 break-words text-3xl font-black">{room.name}</h1><p className="mt-2 break-words text-sm text-slate-600">{room.description}</p><p className="mt-2 text-sm text-slate-500">Giáo viên: {room.owner.name || "Giáo viên Educhi"}</p>
      {manager ? <div className="mt-4 space-y-3"><CopyClassInvite code={room.inviteCode}/><div className="rounded-xl bg-orange-50 p-3 text-sm text-slate-700"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{hasVip ? "VIP" : "Miễn phí"} · {students.length}/{studentLimit} học sinh</strong>{!hasVip && <Link href="/vip" className="rounded-lg bg-orange-500 px-3 py-2 font-bold text-white">Nâng cấp VIP</Link>}</div><p className="mt-1">{!hasVip && !canApprove ? "Đã đạt giới hạn miễn phí. Nâng cấp VIP để duyệt thêm; học sinh hiện tại và điểm số vẫn được giữ." : hasVip ? "Bạn có thể duyệt thêm học sinh trong giới hạn lớp." : "Mỗi lớp miễn phí tối đa 5 học sinh được duyệt."}</p></div></div> : <div className="mt-4"><ClassroomAction payload={{ action: "leave", classroomId: id }} label={approved ? "Rời lớp" : "Hủy yêu cầu"} confirmText="Bạn có chắc muốn rời lớp hoặc hủy yêu cầu?" destination="/classes"/></div>}
    </header>
    {!manager && !approved && <section className={panel}><h2 className="text-xl font-bold text-orange-700">Đang chờ giáo viên duyệt</h2><p className="mt-2 text-sm text-slate-600">Bạn sẽ xem được bài tập khi giáo viên chấp nhận yêu cầu.</p></section>}
    {manager && <>
      <section className={panel}><h2 className="text-xl font-black">Chờ duyệt ({pending.length})</h2><div className="mt-3 divide-y">{pending.map(m => <div key={m.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1 break-words"><p className="font-bold">{m.user.name || "Học sinh"}</p><p className="text-xs text-slate-500 break-all">{m.user.email}</p></div>{canApprove ? <ClassroomAction payload={{ action: "approve", classroomId: id, memberId: m.id }} label="Duyệt"/> : hasVip ? <span className="text-xs font-bold text-slate-500">Lớp đã đầy</span> : <Link href="/vip" className="rounded-xl bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">Nâng VIP để duyệt</Link>}<ClassroomAction payload={{ action: "remove", classroomId: id, memberId: m.id }} label="Từ chối" confirmText="Từ chối yêu cầu này?"/></div>)}</div>{!pending.length && <p className="mt-3 text-sm text-slate-500">Không có yêu cầu mới.</p>}</section>
      <section className={panel}><h2 className="text-xl font-black">Học sinh ({students.length})</h2><div className="mt-3 divide-y">{students.map(m => <div key={m.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1 break-words"><p className="font-bold">{m.user.name || "Học sinh"}</p><p className="text-xs text-slate-500 break-all">{m.user.email}</p></div><Link href={"/classes/" + id + "?student=" + encodeURIComponent(m.id) + "#scores"} className="rounded-xl bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">Xem điểm</Link><ClassroomAction payload={{ action: "remove", classroomId: id, memberId: m.id }} label="Xóa khỏi lớp" confirmText="Xóa học sinh khỏi lớp? Tài khoản và bài làm của học sinh không bị xóa."/></div>)}</div>{!students.length && <p className="mt-3 text-sm text-slate-500">Chưa có học sinh được duyệt.</p>}</section>
    </>}
    {(manager || approved) && <section className={panel}><h2 className="text-xl font-black">Bài tập ({assignments.length})</h2>{manager && <div className="mt-4"><AssignClassExam classroomId={id} exams={available}/><Link href="/exams/create" className="mt-2 inline-block text-sm font-bold text-orange-600">Tạo đề mới →</Link></div>}<div className="mt-3 divide-y">{assignments.map(a => <div key={a.examId} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="break-words font-bold">{a.exam.title}</p><p className="text-xs text-slate-500">Giao lúc {date(a.assignedAt)}</p></div>{a.exam.isPublished && <Link href={"/exams/" + a.examId} className="rounded-xl bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">{manager ? "Xem đề" : "Làm bài"}</Link>}{manager && (hasVip ? <a href={"/api/classrooms/" + encodeURIComponent(id) + "/grades?examId=" + encodeURIComponent(a.examId)} className="rounded-xl border border-orange-200 px-3 py-2 text-xs font-bold text-orange-700" title="Xuất điểm lần nộp gần nhất của từng học sinh">Xuất bảng điểm CSV</a> : <Link href="/vip" className="rounded-xl border border-orange-200 px-3 py-2 text-xs font-bold text-orange-700">VIP · Xuất bảng điểm</Link>)}{manager && <ClassroomAction payload={{ action: "unassign", classroomId: id, examId: a.examId }} label="Bỏ giao" confirmText="Bỏ đề khỏi lớp? Bài làm đã lưu không bị xóa."/>}</div>)}</div>{!assignments.length && <p className="mt-3 text-sm text-slate-500">Chưa có bài tập.</p>}</section>}
    {(manager || approved) && <section id="scores" className={panel + " scroll-mt-24"}><h2 className="text-xl font-black">{manager ? "Điểm từng bài làm" : "Điểm của tôi"}</h2>{manager && <p className="mt-2 text-sm text-slate-600">{selected ? selected.user.name || selected.user.email : "Chọn Xem điểm bên cạnh học sinh."}</p>}{scoreUser && <><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead className="bg-orange-50"><tr>{["Bài làm","Điểm thực tế","Điểm /10","Nộp lúc","Thời gian"].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{attempts.slice(0,50).map(a => <tr key={a.id} className="border-b"><td className="p-3">{a.exam.title}<span className="block text-xs text-slate-500">{a.mode === "PRACTICE" ? "Luyện tập" : "Thi thử"}</span></td><td className="p-3 font-bold">{a.score.toFixed(2)} / {a.maxScore.toFixed(2)}</td><td className="p-3 font-bold text-orange-700">{a.maxScore > 0 ? (a.score / a.maxScore * 10).toFixed(2) : "—"}</td><td className="p-3">{a.submittedAt ? date(a.submittedAt) : "—"}</td><td className="p-3">{Math.floor(a.durationSeconds / 60)}p {a.durationSeconds % 60}s</td></tr>)}</tbody></table></div>{!attempts.length && <p className="mt-3 text-sm text-slate-500">Chưa có bài nộp trong lớp.</p>}<div className="mt-4 flex gap-4 text-sm font-bold text-orange-700">{page > 1 && <Link href={pageLink(page-1)}>← Trang trước</Link>}{attempts.length > 50 && <Link href={pageLink(page+1)}>Trang sau →</Link>}</div></>}</section>}
  </div>;
}
