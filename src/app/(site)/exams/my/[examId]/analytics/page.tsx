import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildPracticeAnalytics } from "@/lib/group-practice-analytics";
import { RichContent } from "@/components/rich-content";

export default async function PersonalExamAnalyticsPage({ params, searchParams }: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ round?: string; source?: string; mode?: string }>;
}) {
  const { examId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/exams/my/${examId}/analytics`);
  const exam = await prisma.exam.findFirst({
    where: { id: examId, ownerId: user.id },
    select: { title: true, questions: { orderBy: { position: "asc" }, select: {
      id: true, position: true, type: true, prompt: true, answerOptions: { orderBy: { label: "asc" }, select: { id: true, label: true, isCorrect: true } },
    } } },
  });
  if (!exam) notFound();
  const query = await searchParams;
  const source = query.source === "outside" || query.source === "group" ? query.source : "all";
  const mode = query.mode === "PRACTICE" || query.mode === "MOCK" ? query.mode : "all";
  const attempts = await prisma.attempt.findMany({
    where: { examId, status: "SUBMITTED",
      ...(source === "outside" ? { studyGroupId: null } : source === "group" ? { studyGroupId: { not: null } } : {}),
      ...(mode === "all" ? {} : { mode }),
    },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: { id: true, userId: true, user: { select: { name: true } }, answers: { select: { questionId: true, value: true, isCorrect: true } } },
  });
  const namesById = new Map(attempts.map(a => [a.userId, a.user.name]));
  const requested = Number(query.round ?? 1);
  const round = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const initial = buildPracticeAnalytics(exam.questions, attempts, round);
  const activeRound = Math.min(round, Math.max(1, initial.rounds));
  const stats = activeRound === round ? initial : buildPracticeAnalytics(exam.questions, attempts, activeRound);
  const names = (userId: string) => namesById.get(userId) || "Người dùng Educhi";
  const questionById = new Map(exam.questions.map((q) => [q.id, q]));
  const href = `/exams/my/${examId}/analytics`;
  const url = (nextRound: number, nextSource = source, nextMode = mode) => href + "?" + new URLSearchParams({ round: String(nextRound), source: nextSource, mode: nextMode }).toString();
  const pct = (n: number | null) => n === null ? "—" : (n * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + "%";
  return <main className="min-h-screen bg-[#fffdf6] px-4 py-8 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-5xl">
      <Link href="/exams/my" className="text-sm font-bold text-orange-600">← Quay lại kho đề của bạn</Link>
      <p className="mt-5 text-xs font-black uppercase tracking-widest text-orange-500">Kho đề cá nhân · Báo cáo riêng của người ra đề</p>
      <h1 className="mt-2 text-3xl font-black">Thống kê kết quả đề</h1>
      <p className="mt-2 font-semibold text-slate-600">{exam.title}</p>
      <p className="mt-2 text-sm text-slate-500">Thống kê đúng/sai từ các bài đã nộp của đề bạn tạo, kể cả đề được làm qua link chia sẻ. Luyện đề không tính điểm. Báo cáo này không thay đổi điểm thi thử.</p>
      <div className="mt-6 space-y-3 rounded-2xl border border-orange-100 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-bold">Nguồn:</span>
          {([["all", "Tất cả"], ["outside", "Ngoài nhóm"], ["group", "Trong nhóm"]] as const).map(([key, label]) => <Link key={key} href={url(1, key, mode)} aria-current={source === key ? "page" : undefined} className={source === key ? "rounded-xl bg-orange-500 px-3 py-2 font-bold text-white" : "rounded-xl bg-slate-100 px-3 py-2 font-bold text-slate-700"}>{label}</Link>)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-bold">Chế độ:</span>
          {([["all", "Tất cả"], ["PRACTICE", "Luyện đề"], ["MOCK", "Thi thử"]] as const).map(([key, label]) => <Link key={key} href={url(1, source, key)} aria-current={mode === key ? "page" : undefined} className={mode === key ? "rounded-xl bg-orange-500 px-3 py-2 font-bold text-white" : "rounded-xl bg-slate-100 px-3 py-2 font-bold text-slate-700"}>{label}</Link>)}
        </div>
        <p className="text-xs text-slate-500">Ngoài nhóm gồm mọi lượt không có mã nhóm, kể cả dữ liệu cũ chưa được gắn mã nhóm. Muốn xem riêng từng nhóm, mở báo cáo của đề trong nhóm đó.</p>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Người đã nộp", stats.participants],
          ["Tổng lượt nộp", stats.totalAttempts],
          ["Số đợt làm", stats.rounds],
          ["Người làm đợt này", stats.selectedCount],
        ].map(([label, value]) => <section key={label} className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-black text-orange-600">{value}</p>
        </section>)}
      </div>
      <section className="mt-6 rounded-2xl border border-orange-100 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">Đợt làm {activeRound}</h2><p className="text-xs text-slate-500">Đợt n là lượt nộp thứ n của mỗi người, mỗi người chỉ tính một lần.</p></div>
          <div className="flex items-center gap-3 text-sm font-bold">
            {activeRound > 1 && <Link className="text-orange-700" href={url(activeRound - 1)}>← Trước</Link>}
            <span>{activeRound}/{Math.max(stats.rounds, 1)}</span>
            {activeRound < stats.rounds && <Link className="text-orange-700" href={url(activeRound + 1)}>Sau →</Link>}
          </div>
        </div>
        {stats.selectedCount === 0 ? <p className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Chưa có bài nộp phù hợp với bộ lọc.</p> : <>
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
              {row.wrongUsers.length > 0 && <p className="mt-3 text-sm text-slate-600">Người trả lời sai: {row.wrongUsers.map(names).join(", ")}</p>}
            </details>)}
          </div>
        </>}
      </section>
      <section className="mt-6 rounded-2xl border border-orange-100 bg-white p-5">
        <h2 className="text-lg font-black">Lượt nộp từng người</h2>
        <div className="mt-3 divide-y divide-slate-100">{stats.memberRounds.map((member) => <div key={member.userId} className="flex justify-between gap-3 py-2 text-sm">
          <span>{names(member.userId)}</span><span className="font-semibold">{member.count} lượt</span>
        </div>)}</div>
      </section>
    </div>
  </main>;
}
