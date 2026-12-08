import Link from "next/link";
import { redirect } from "next/navigation";
import { ExamCreator } from "@/components/exam-creator";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasActiveSubscription } from "@/lib/access";
import { FREE_STUDENT_EXAM_LIMIT, freeStudentExamRemaining, canCreatePersonalExam, STUDENT_EXAM_LIMIT_MESSAGE } from "@/lib/exam-create-quota";

export default async function CreateExamPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/exams/create");
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { personalExamCreatedCount: true } });
  if (!account) redirect("/login?callbackUrl=/exams/create");
  const hasVip = user.role === "STUDENT" ? await hasActiveSubscription(user.id) : false;
  const remaining = freeStudentExamRemaining(account.personalExamCreatedCount);
  if (!canCreatePersonalExam(user.role, account.personalExamCreatedCount, hasVip)) {
    return <main className="mx-auto min-h-[65vh] max-w-2xl px-4 py-10 pb-24">
      <section className="rounded-3xl border border-orange-100 bg-white p-6 text-center shadow-sm sm:p-9">
        <p className="text-xs font-black uppercase tracking-widest text-orange-600">Tạo đề thi · Gói miễn phí</p>
        <h1 className="mt-3 text-2xl font-black text-slate-950">Đã sử dụng {FREE_STUDENT_EXAM_LIMIT}/{FREE_STUDENT_EXAM_LIMIT} lượt miễn phí</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{STUDENT_EXAM_LIMIT_MESSAGE} Các đề đã tạo vẫn được giữ trong kho của bạn.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/vip" className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-bold text-white">Nâng cấp VIP</Link><Link href="/exams/my" className="rounded-xl border border-orange-200 px-5 py-3 text-sm font-bold text-orange-700">Về kho đề thi</Link></div>
      </section>
    </main>;
  }
  const subjects = await prisma.subject.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true, family: true },
  });
  return <>
    {user.role === "STUDENT" && <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm font-semibold text-slate-700">{hasVip ? "VIP · Tạo thêm đề trong thời hạn VIP" : "Gói miễn phí · Còn " + remaining + "/" + FREE_STUDENT_EXAM_LIMIT + " lượt tạo đề"}{!hasVip && <Link href="/vip" className="font-bold text-orange-700 underline">Nâng cấp VIP</Link>}</div></div>}
    <ExamCreator subjects={subjects} role={user.role} />
  </>;
}
