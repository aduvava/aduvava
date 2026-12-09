import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildPracticeAnalytics } from "@/lib/group-practice-analytics";
import { RichContent } from "@/components/rich-content";

export default async function GroupAnalyticsPage({ params, searchParams }: {
  params: Promise<{ id: string; examId: string }>;
  searchParams: Promise<{ round?: string }>;
}) {
  const { id, examId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/nhom-hoc/${id}/thong-ke/${examId}`);
  const share = await prisma.studyGroupExam.findFirst({
    where: { groupId: id, examId, sharedById: user.id, exam: { ownerId: user.id, isPublished: true },
      group: { members: { some: { userId: user.id } } } },
    include: { group: { select: { name: true, members: { select: { userId: true, joinedAt: true, user: { select: { name: true } } } } } },
      exam: { select: { title: true, questions: { orderBy: { position: "asc" }, select: { id: true, position: true, type: true, prompt: true, answerOptions: { orderBy: { label: "asc" }, select: { id: true, label: true, isCorrect: true } } } } } } },
  });
  if (!share) notFound();
  const members = new Map(share.group.members.map((m) => [m.userId, m]));
  const attempts = await prisma.attempt.findMany({
    where: { studyGroupId: id, examId, mode: "PRACTICE", status: "SUBMITTED", startedAt: { gte: share.createdAt },
      userId: { in: Array.from(members.keys()) } },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: { id: true, userId: true, startedAt: true, answers: { select: { questionId: true, value: true, isCorrect: true } } },
  });
  const currentAttempts = attempts.filter((a) => a.startedAt >= members.get(a.userId)!.joinedAt);
  const requested = Number((await searchParams).round ?? 1);
  const round = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const initial = buildPracticeAnalytics(share.exam.questions, currentAttempts, round);
  const activeRound = Math.min(round, Math.max(1, initial.rounds));
  const stats = activeRound === round ? initial : buildPracticeAnalytics(share.exam.questions, currentAttempts, activeRound);
  const names = (userId: string) => members.get(userId)?.user.name || "Thành viên Educhi";
  const questionById = new Map(share.exam.questions.map((q) => [q.id, q]));
  const href = `/nhom-hoc/${id}/thong-ke/${examId}`;
  const pct = (n: number | null) => n === null ? "—" : (n * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + "%";
  return <main className="min-h-screen bg-[#fffdf6] px-4 py-8 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-5xl">
      <Link href={`/nhom-hoc/${id}`} className="text-sm font-bold text-orange-600">← Quay lại nhóm</Link>
      <p className="mt-5 text-xs font-black uppercase tracking-widest text-orange-500">{share.group.name} · Báo cáo riêng của người ra đề</p>
      <h1 className="mt-2 text-3xl font-black">Thống kê luyện đề</h1>
      <p className="mt-2 font-semibold text-slate-600">{share.exam.title}</p>
      <p className="mt-2 text-sm text-slate-500">Không tính điểm. Chỉ ghi nhận lượt luyện đã nộp và kết quả đúng/sai. Báo cáo chỉ gồm lượt bắt đầu từ nhóm này sau khi chia sẻ đề.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Thành viên đã luyện", `${stats.participants}/${members.size}`],
          ["Tổng lượt luyện", stats.totalAttempts],
          ["Số đợt luyện", stats.rounds],
          ["Người làm đợt này", stats.selectedCount],
        ].map(([label, value]) => <section key={label} className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-black text-orange-600">{value}</p>
        </section>)}
      </div>
      <section className="mt-6 rounded-2xl border border-orange-100 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">Đợt luyện {activeRound}</h2><p className="text-xs text-slate-500">Đợt n là lượt nộp thứ n của mỗi thành viên, mỗi người chỉ tính một lần.</p></div>
          <div className="flex items-center gap-3 text-sm font-bold">
            {activeRound > 1 && <Link className="text-orange-700" href={href + "?round=" + (activeRound - 1)}>← Trước</Link>}
            <span>{activeRound}/{Math.max(stats.rounds, 1)}</span>
            {activeRound < stats.rounds && <Link className="text-orange-700" href={href + "?round=" + (activeRound + 1)}>Sau →</Link>}
          </div>
        </div>
        {stats.selectedCount === 0 ? <p className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Chưa có thành viên nộp lượt luyện này.</p> : <>
          <p className="mt-4 text-sm text-slate-500">Sắp xếp câu có tỷ lệ sai cao nhất. Tỷ lệ sai = số sai / số câu đã trả lời và được đánh giá; bỏ trống và tự luận chưa đánh giá được tách riêng.</p>
          {stats.rows[0]?.wrong && stats.rows[0].wrongRate !== null ? <p className="mt-4 rounded-xl bg-orange-50 p-4 font-bold text-orange-800">Câu sai nhiều nhất theo tỷ lệ: Câu {stats.rows[0].position} · {pct(stats.rows[0].wrongRate)}</p> : null}
          <div className="mt-4 space-y-3">
            {stats.rows.map((row) => <details key={row.id} className="rounded-xl border border-slate-200 p-4">
              <summary className="cursor-pointer font-bold">
                <span className="mr-3">Câu {row.position}</span>
                <span className="text-red-700">{row.wrong}/{row.graded} sai · {pct(row.wrongRate)}</span>
                <span className="ml-3 text-xs font-normal text-slate-500">{row.answered}/{stats.selectedCount} trả lời</span>
              </summary>
              <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                {[[row.correct, "bg-emerald-500"], [row.wrong, "bg-red-500"], [row.pending, "bg-amber-400"], [row.skipped, "bg-slate-300"]].map(([count, color]) => <span key={String(color)} className={String(color)} style={{ width: `${Number(count) / stats.selectedCount * 100}%` }} />)}
              </div>
              <p className="mt-3 text-sm"><span className="text-emerald-700">Đúng: {row.correct} ({pct(row.graded ? row.correct / row.graded : null)})</span> · Sai: {row.wrong} · Bỏ trống: {row.skipped} · Chưa đánh giá: {row.pending}</p>
              <div className="mt-4"><RichContent value={questionById.get(row.id)!.prompt} /></div>
              {row.options.length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2">{row.options.map((o) => <div key={o.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                {o.label}{questionById.get(row.id)!.answerOptions.find((x) => x.id === o.id)?.isCorrect ? " (đúng)" : ""}: {o.count} người · {pct(row.answered ? o.count / row.answered : null)}
              </div>)}</div>}
              {row.wrongUsers.length > 0 && <p className="mt-3 text-sm text-slate-600">Thành viên trả lời sai: {row.wrongUsers.map(names).join(", ")}</p>}
            </details>)}
          </div>
        </>}
      </section>
      <section className="mt-6 rounded-2xl border border-orange-100 bg-white p-5">
        <h2 className="text-lg font-black">Lượt luyện từng thành viên</h2>
        <div className="mt-3 divide-y divide-slate-100">{share.group.members.map((member) => <div key={member.userId} className="flex justify-between gap-3 py-2 text-sm">
          <span>{names(member.userId)}</span><span className="font-semibold">{stats.memberRounds.find((m) => m.userId === member.userId)?.count ?? 0} lượt</span>
        </div>)}</div>
      </section>
    </div>
  </main>;
}
