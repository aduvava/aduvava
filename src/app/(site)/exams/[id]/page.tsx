import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock3,
  Lightbulb,
  SearchCheck,
  ShieldCheck,
  Target,
  TimerReset,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessExam } from "@/lib/access";
import { AttemptStartButton } from "@/components/attempt-start-button";
import { ExamAccessGate } from "@/components/exam-access-gate";
import { getNationalExamRule, getNationalQuestionCount } from "@/lib/national-exam-rules";
import { getSpecialExamTrack } from "@/lib/special-exam-tracks";
import { assessmentQuestionCount, getAssessmentRule, getAssessmentVariant } from "@/lib/special-exam-rules";

export default async function ExamDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ classTitle?: string }>;
}) {
  const { id } = await params;
  const titleFromClass = (await searchParams)?.classTitle?.trim();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/exams/${id}`);

  const exam = await prisma.exam.findFirst({
    where: { OR: [{ id }, { slug: id }, { code: id }], isPublished: true },
    include: {
      subject: true,
      _count: { select: { questions: true, attempts: true } },
    },
  });
  if (!exam) notFound();

  const allowed = await canAccessExam(user.id, exam);
  const lockedBySharing = Boolean(exam.ownerId && exam.ownerId !== user.id && exam.shareMode !== "PUBLIC");
  const specialTrack = exam.specialExamTrack ? getSpecialExamTrack(exam.specialExamTrack) : null;
  const nationalRule = !specialTrack && exam.educationLevel === "THPTQG" ? getNationalExamRule(exam.subject.slug) : undefined;
  const assessmentRule = getAssessmentRule(exam.specialExamTrack);
  const storedStructure = exam.examStructure && typeof exam.examStructure === "object" && !Array.isArray(exam.examStructure)
    ? exam.examStructure as Record<string, unknown> : null;
  const variantId = typeof storedStructure?.variantId === "string" ? storedStructure.variantId : null;
  const assessmentVariant = assessmentRule && variantId ? getAssessmentVariant(exam.specialExamTrack, variantId) : null;
  const questionCount = nationalRule ? getNationalQuestionCount(nationalRule) : exam._count.questions;
  const displayedParts = nationalRule?.parts.filter((part) => part.count > 0) ?? [];
  const displayTitle = titleFromClass && titleFromClass.length <= 120 ? titleFromClass : exam.title;

  return (
    <div className="exam-intro-page min-h-[calc(100vh-76px)] bg-[#fffdf6] pb-16">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link href={specialTrack ? `/exams/special/${specialTrack.slug}` : `/subjects/${exam.subject.slug}`} className="inline-flex items-center gap-2 text-sm font-bold text-slate-500 transition hover:text-orange-500">
          <ArrowLeft className="h-5 w-5" /> {specialTrack ? `Quay lại đề ${specialTrack.label}` : "Quay lại môn học"}
        </Link>

        <section className="mt-6 rounded-[2.5rem] border border-orange-100 bg-white px-5 py-8 text-center shadow-sm sm:px-10 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-orange-500">
            {specialTrack ? `Kỳ thi ${specialTrack.label}` : exam.educationLevel === "THPTQG" ? "Đề thi theo cấu trúc THPTQG" : "Đề luyện tập"}
          </p>
          <h1 className="mx-auto mt-3 max-w-4xl text-3xl font-black leading-tight text-slate-950 sm:text-5xl">{displayTitle}</h1>
          <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-slate-500 sm:text-base">{exam.description}</p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-2xl bg-orange-50 px-5 py-3 font-black text-orange-600">
              <Clock3 className="h-5 w-5" /> {exam.durationMinutes} phút
            </span>
            <span className="inline-flex items-center gap-2 rounded-2xl bg-blue-50 px-5 py-3 font-black text-blue-600">
              <BookOpen className="h-5 w-5" /> {questionCount} câu hỏi
            </span>
          </div>

          {exam.ownerId === user.id ? <Link href={`/exams/my/${exam.id}/analytics`} className="mt-5 inline-flex rounded-xl border border-orange-200 bg-orange-50 px-5 py-3 text-sm font-black text-orange-700 hover:bg-orange-100">Thống kê kết quả</Link> : null}
          <div className="mt-9 rounded-[2rem] bg-slate-50 p-5 text-left sm:p-8">
            <h2 className="flex items-center gap-3 text-xl font-black text-slate-900 sm:text-2xl">
              <AlertCircle className="h-7 w-7 text-orange-500" /> Nội quy & Cấu trúc đề thi
            </h2>

            {assessmentVariant && assessmentRule ? (
              <div className="mt-6 rounded-2xl border border-blue-200 bg-white p-5">
                <h3 className="font-black text-blue-800">Cấu trúc {assessmentRule.label} · {assessmentVariant.label}</h3>
                <p className="mt-2 text-sm text-slate-600">
                  {assessmentQuestionCount(assessmentVariant)} câu · {assessmentRule.durationMinutes} phút ·
                  {assessmentRule.scoreMode === "RAW" ? " chấm theo số câu đúng / thang " + assessmentRule.maxPoints :
                    assessmentRule.scoreMode === "IRT" ? " điểm luyện tập theo số câu đúng, không phải điểm IRT chính thức" :
                    " 75 điểm trắc nghiệm tự chấm + 25 điểm tự luận chờ chấm"}
                </p>
                <ul className="mt-3 space-y-3 text-sm leading-6 text-slate-700">
                  {assessmentVariant.parts.map((part) => (
                    <li key={part.key} className="rounded-xl bg-slate-50 px-4 py-3">
                      <strong>{part.label}</strong>{part.durationMinutes ? " · " + part.durationMinutes + " phút" : ""}
                      <ul className="mt-1 pl-4">
                        {part.blocks.map((block) => (
                          <li key={block.key}>• {block.label}: {block.count} câu
                            {assessmentRule.scoreMode !== "IRT" ? " · " + block.pointsPerQuestion + " điểm/câu" : ""}
                            {block.allowedTypes && block.allowedTypes.length > 1 ? " · Hỗn hợp dạng câu" : ""}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
                {exam._count.questions !== assessmentQuestionCount(assessmentVariant) ? (
                  <p className="mt-3 font-bold text-red-600">Đề này chưa đủ số câu theo cấu trúc đã chọn. Vui lòng báo quản trị viên kiểm tra.</p>
                ) : null}
              </div>
            ) : null}
            {specialTrack && !assessmentVariant ? (
              <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
                Đề ĐGNL cũ chưa có xác nhận cấu trúc mới; số câu và cách chấm có thể khác bài thi chính thức.
              </p>
            ) : null}
            {!specialTrack && displayedParts.length ? (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-black text-slate-800">Cấu trúc đề ({displayedParts.length} phần):</h3>
                <ul className="mt-3 space-y-3 text-sm leading-6 text-slate-600 sm:text-base">
                  {displayedParts.map((part) => (
                    <li key={part.key}>
                      <strong>{part.label} ({part.count} câu):</strong>{" "}
                      {part.questionType === "SINGLE_CHOICE"
                        ? `Trắc nghiệm nhiều lựa chọn (${part.pointsPerQuestion.toFixed(2)}đ/câu)`
                        : part.questionType === "TRUE_FALSE_SET"
                          ? "Trắc nghiệm Đúng/Sai, mỗi câu gồm 4 ý"
                          : part.questionType === "SHORT_ANSWER"
                            ? "Trắc nghiệm trả lời ngắn"
                            : "Tự luận"}
                    </li>
                  ))}
                </ul>
              </div>
            ) : !specialTrack ? (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-600">
                Thời gian và số lượng câu hỏi của đề này do người tạo đề quy định.
              </div>
            ) : null}
          </div>

          <div className="mt-5 grid gap-4 text-left sm:mt-7 sm:gap-6 lg:grid-cols-2">
            <section className="rounded-[1.5rem] border border-orange-100 bg-white p-3 shadow-sm sm:rounded-[2rem] sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900 sm:gap-3 sm:text-xl">
                <ShieldCheck className="h-5 w-5 shrink-0 text-orange-500 sm:h-6 sm:w-6" /> Lưu ý khi làm bài
              </h2>
              <div className="mt-3 space-y-2.5 text-[13px] leading-5 text-slate-600 sm:mt-5 sm:space-y-4 sm:text-base sm:leading-7">
                {[
                  "Hệ thống sẽ tự động nộp bài khi hết thời gian.",
                  "Hệ thống sẽ tự động lưu bài làm của bạn liên tục.",
                  "Không chuyển tab hoặc thoát toàn màn hình trong quá trình làm bài. Hệ thống có thể ghi nhận vi phạm.",
                  "Kết quả và lời giải chi tiết sẽ hiển thị ngay sau khi nộp bài.",
                ].map((note) => (
                  <p key={note} className="flex items-start gap-2.5 rounded-xl bg-orange-50/70 px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500 sm:mt-1 sm:h-5 sm:w-5" />
                    <span>{note}</span>
                  </p>
                ))}
              </div>
            </section>

            <section className="rounded-[1.5rem] border border-blue-100 bg-white p-3 shadow-sm sm:rounded-[2rem] sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900 sm:gap-3 sm:text-xl">
                <Lightbulb className="h-5 w-5 shrink-0 text-amber-500 sm:h-6 sm:w-6" /> Mẹo để đạt điểm cao
              </h2>
              <div className="mt-3 grid gap-2.5 sm:mt-5 sm:gap-4">
                {[
                  {
                    title: "Đọc kỹ từ khóa phủ định",
                    text: 'Hãy đặc biệt chú ý đến các từ khóa như "KHÔNG", "NGOẠI TRỪ" hoặc "SAI" để tránh mắc bẫy đáng tiếc.',
                    Icon: SearchCheck,
                    tone: "bg-amber-50 text-amber-600",
                  },
                  {
                    title: "Loại trừ đáp án sai rõ ràng",
                    text: "Nếu chưa chắc chắn 100% đâu là đáp án đúng, hãy loại bỏ ngay những phương án sai rõ ràng để tăng tỷ lệ chọn trúng.",
                    Icon: Target,
                    tone: "bg-blue-50 text-blue-600",
                  },
                  {
                    title: "Dành thời gian rà soát",
                    text: "Đừng vội nộp bài khi vừa làm xong. Hãy dành 7 - 10 phút cuối giờ để kiểm tra lại toàn bộ bài, nhất là câu khó đã đánh dấu.",
                    Icon: TimerReset,
                    tone: "bg-emerald-50 text-emerald-600",
                  },
                ].map(({ title, text, Icon, tone }) => (
                  <div key={title} className="flex gap-2.5 rounded-xl bg-slate-50 p-3 sm:gap-4 sm:rounded-2xl sm:p-4">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl ${tone}`}>
                      <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black leading-5 text-slate-900 sm:text-base sm:leading-normal">{title}</h3>
                      <p className="mt-1 text-[13px] leading-5 text-slate-600 sm:text-sm sm:leading-6">{text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="mt-9 flex justify-center">
            {allowed ? (
              <AttemptStartButton examId={exam.id} />
            ) : lockedBySharing ? (
              <div className="w-full">
                <ExamAccessGate examId={exam.id} mode={exam.shareMode} />
              </div>
            ) : (
              <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5 text-left">
                <p className="font-black text-slate-800">Đề này thuộc gói PRO.</p>
                <Link href="/vip" className="mt-4 inline-flex rounded-full bg-orange-500 px-5 py-3 text-sm font-black text-white">
                  Nạp vip
                </Link>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
