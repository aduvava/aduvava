import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { handleRouteError, HttpError, jsonOk, requireUser } from "@/lib/api";
import { calculateExamExp, getVietnamDayRange, isRankedExam } from "@/lib/exp-system";
import { scoreExam, type ScoringQuestion } from "@/lib/scoring";
import { canAccessExam } from "@/lib/access";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    // Serialize rewards per user, not just per attempt: two different attempts
    // must not both calculate EXP against the same remaining daily allowance.
    // Every answer save/helper use locks the attempt row, so acquiring it here
    // also ensures scoring sees the last committed answers.
    const outcome = await prisma.$transaction(async (tx) => {
      const userLock = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
      `;
      if (!userLock.length) throw new HttpError(401, "Authentication required");
      const attemptLock = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Attempt" WHERE "id" = ${id} AND "userId" = ${user.id} FOR UPDATE
      `;
      if (!attemptLock.length) throw new HttpError(404, "Attempt not found");

    const attempt = await tx.attempt.findFirst({
      where: { id, userId: user.id },
      include: {
        answers: true,
        exam: {
          include: {
            subject: true,
            questions: {
              orderBy: { position: "asc" },
              include: { answerOptions: true, topic: true },
            },
          },
        },
      },
    });

    if (!attempt) throw new HttpError(404, "Attempt not found");
    if (attempt.status === "SUBMITTED") {
      return { attemptId: attempt.id, resultId: attempt.id, score: attempt.mode === "PRACTICE" ? null : attempt.score, maxScore: attempt.mode === "PRACTICE" ? null : attempt.maxScore };
    }
    if (attempt.status !== "IN_PROGRESS") throw new HttpError(409, "Bài thi đã kết thúc.");
    if (!(await canAccessExam(user.id, attempt.exam, tx))) throw new HttpError(403, "Bạn không còn quyền truy cập đề thi này.");
    const isPractice = attempt.mode === "PRACTICE";
    if (attempt.studyGroupId && !(await tx.studyGroupExam.findFirst({
      where: { groupId: attempt.studyGroupId, examId: attempt.examId, createdAt: { lte: attempt.startedAt }, group: { members: { some: { userId: user.id } } } },
      select: { examId: true },
    }))) throw new HttpError(403, "Bạn không còn quyền luyện đề trong nhóm này.");
    // Submission may happen after the deadline to grade answers already saved.
    // Answer writes are separately rejected at the server-side deadline.

    const questions = attempt.exam.questions.map((question) => ({
      id: question.id,
      type: question.type,
      points: question.points,
      correctText: question.correctText,
      topic: question.topic ? { id: question.topic.id, name: question.topic.name } : null,
      answerOptions: question.answerOptions.map((option) => ({
        id: option.id,
        label: option.label,
        content: option.content,
        isCorrect: option.isCorrect,
      })),
    })) satisfies ScoringQuestion[];

    const answerMap = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));
    const structure = attempt.exam.examStructure;
    const verifiedAssessment = Boolean(attempt.exam.specialExamTrack && structure && typeof structure === "object" && !Array.isArray(structure) && typeof (structure as Record<string, unknown>).variantId === "string");
    const baseResult = scoreExam(questions, attempt.answers.map((answer) => ({ questionId: answer.questionId, value: answer.value })), { specialExamTrack: verifiedAssessment ? attempt.exam.specialExamTrack : null });
    const questionScores = [...baseResult.questionScores];

    const result = {
      score: Number(questionScores.reduce((sum, item) => sum + item.score, 0).toFixed(2)),
      maxScore: baseResult.maxScore,
      questionScores,
    };
    const scoreByQuestion = new Map(result.questionScores.map((item) => [item.questionId, item]));

    await Promise.all(
      attempt.exam.questions.map((question) => {
        const current = answerMap.get(question.id);
        const scored = scoreByQuestion.get(question.id);
        return tx.attemptAnswer.upsert({
          where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
          update: { isCorrect: scored?.isCorrect ?? null, score: isPractice ? 0 : (scored?.score ?? 0) },
          create: {
            attemptId: attempt.id,
            questionId: question.id,
            value: current?.value ?? Prisma.JsonNull,
            isCorrect: scored?.isCorrect ?? null,
            score: isPractice ? 0 : (scored?.score ?? 0),
          },
        });
      }),
    );

    const topicStats = new Map<string, { name: string; score: number; maxScore: number }>();
    for (const question of questions) {
      if (!question.topic) continue;
      const scored = scoreByQuestion.get(question.id);
      const current = topicStats.get(question.topic.id) ?? { name: question.topic.name, score: 0, maxScore: 0 };
      if (isPractice) {
        if (scored?.isCorrect !== null && scored?.isCorrect !== undefined) {
          current.score += scored.isCorrect ? 1 : 0;
          current.maxScore += 1;
        }
      } else {
        current.score += scored?.score ?? 0;
        current.maxScore += question.points;
      }
      topicStats.set(question.topic.id, current);
    }

    const topicScores = Array.from(topicStats.entries()).map(([topicId, item]) => ({
      topicId,
      ...item,
      ratio: item.maxScore ? item.score / item.maxScore : 0,
    }));
    const weakTopics = topicScores.filter((item) => item.ratio < 0.6);
    const now = new Date();
    const elapsed = Math.max(0, Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000));
    const durationSeconds = Math.min(elapsed, (attempt.timeLimitMinutes ?? attempt.exam.durationMinutes) * 60 + attempt.extraTimeSeconds);
    const feedback =
      result.maxScore && result.score / result.maxScore >= 0.8
        ? "Bạn đang kiểm soát tốt đề này. Ưu tiên luyện tốc độ và giảm lỗi sai nhỏ."
        : "Nên chữa kỹ câu sai và ôn lại các chuyên đề yếu trước khi làm đề mới.";

    await tx.resultSummary.upsert({
      where: { attemptId: attempt.id },
      update: { weakTopics, topicScores, feedback },
      create: { attemptId: attempt.id, weakTopics, topicScores, feedback },
    });


    // Each submitted wrong/partial-credit answer becomes an independent review item.
    // Repeated submission is guarded above by status === SUBMITTED.
    const wrongAnswers = result.questionScores.filter((item) => item.isCorrect === false);
    await Promise.all(wrongAnswers.map((item) => tx.reviewItem.upsert({
      where: { userId_questionId: { userId: user.id, questionId: item.questionId } },
      create: {
        userId: user.id,
        questionId: item.questionId,
        nextReviewAt: now,
        lastWrongAt: now,
      },
      update: {
        wrongCount: { increment: 1 },
        correctStreak: 0,
        masteredAt: null,
        nextReviewAt: now,
        lastWrongAt: now,
      },
    })));

    if (isPractice) {
      await tx.attempt.update({ where: { id: attempt.id }, data: {
        status: "SUBMITTED", submittedAt: now, durationSeconds, score: 0, maxScore: 0,
      } });
      return { attemptId: attempt.id, resultId: attempt.id, score: null, maxScore: null, weakTopics, expReward: 0 };
    }

    const dayRange = getVietnamDayRange(now);
    const previousAttemptCount = await tx.attempt.count({
      where: {
        userId: user.id,
        examId: attempt.examId,
        status: "SUBMITTED",
        mode: "MOCK",
        id: { not: attempt.id },
      },
    });
    const [todayEarned, activity] = await Promise.all([
      tx.walletTransaction.aggregate({
        where: {
          userId: user.id,
          currency: "EXP",
          reason: "EXAM_COMPLETED",
          amount: { gt: 0 },
          createdAt: { gte: dayRange.start, lt: dayRange.end },
        },
        _sum: { amount: true },
      }),
      tx.walletTransaction.findMany({
        where: {
          userId: user.id,
          currency: "EXP",
          reason: "EXAM_COMPLETED",
          amount: { gt: 0 },
          createdAt: { lt: dayRange.end },
        },
        select: { createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 120,
      }),
    ]);
    const expBreakdown = calculateExamExp({
      rankedEligible: isRankedExam(attempt.exam),
      questionScores: result.questionScores,
      score: result.score,
      maxScore: result.maxScore,
      durationSeconds,
      durationMinutes: attempt.timeLimitMinutes ?? attempt.exam.durationMinutes,
      examType: attempt.exam.type,
      examStructure: attempt.exam.examStructure,
      previousAttemptCount,
      todayEarnedExp: todayEarned._sum.amount ?? 0,
      activityDates: activity.map((item) => item.createdAt),
      now,
    });
    const expReward = expBreakdown.expReward;
    const expNote =
      !expBreakdown.rankedEligible
        ? `Hoàn thành ${attempt.exam.title}: đề cá nhân không cộng EXP xếp hạng`
        : expReward > 0
        ? `Hoàn thành ${attempt.exam.title}: +${expReward} EXP`
        : previousAttemptCount >= 2
          ? `Hoàn thành ${attempt.exam.title}: không cộng EXP vì đã làm đề này từ lần 3`
          : `Hoàn thành ${attempt.exam.title}: không cộng EXP vì đã đạt giới hạn EXP hôm nay`;

    await Promise.all([
      tx.attempt.update({
        where: { id: attempt.id },
        data: { status: "SUBMITTED", submittedAt: now, durationSeconds, score: result.score, maxScore: result.maxScore },
      }),
      tx.user.update({
        where: { id: user.id },
        data: { exp: { increment: expReward } },
      }),
      tx.walletTransaction.create({
        data: {
          userId: user.id,
          currency: "EXP",
          amount: expReward,
          reason: "EXAM_COMPLETED",
          reference: `attempt-exp-${attempt.id}`,
          note: expNote,
          metadata: {
            attemptId: attempt.id,
            examId: attempt.examId,
            score: result.score,
            maxScore: result.maxScore,
            expSystem: expBreakdown,
          },
        },
      }),
      tx.notification.create({
        data: {
          userId: user.id,
          title: expReward > 0 ? `Bạn nhận được ${expReward} EXP` : "Bài làm đã được ghi nhận",
          message: expReward > 0 ? `Hoàn thành ${attempt.exam.title} đã giúp bạn tích lũy thêm EXP.` : expNote,
          href: `/results/${attempt.id}`,
        },
      }),
    ]);

    return { attemptId: attempt.id, resultId: attempt.id, score: result.score, maxScore: result.maxScore, weakTopics, expReward, expBreakdown };
    }, { maxWait: 15000, timeout: 45000 });
    return jsonOk(outcome);
  } catch (error) {
    return handleRouteError(error);
  }
}
