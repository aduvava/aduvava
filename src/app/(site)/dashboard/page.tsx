import { redirect } from "next/navigation";
import { StudentDashboard } from "@/components/student-dashboard";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isStudentOnboardingComplete } from "@/lib/onboarding";
import { equipmentSlotFor } from "@/lib/store-equipment";
import { getAttendance } from "@/lib/attendance-store";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/dashboard");
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { grade: true, school: true, province: true },
  });
  if (user.role === "STUDENT" && !isStudentOnboardingComplete(profile)) {
    redirect("/onboarding?callbackUrl=/dashboard");
  }

  const now = new Date();
  const [inProgressAttempt, attempts, account, subjects, attendance] = await Promise.all([
    prisma.attempt.findFirst({
      where: { userId: user.id, status: "IN_PROGRESS" },
      select: { id: true, exam: { select: { title: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.attempt.findMany({
      where: { userId: user.id, status: "SUBMITTED" },
      select: { examId: true, mode: true, score: true, maxScore: true, exam: { select: { subjectId: true, educationLevel: true } } },
      orderBy: { submittedAt: "desc" },
      take: 30,
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { equippedAvatarItemId: true, equippedDashboardImageId: true },
    }),
    prisma.subject.findMany({
      select: { slug: true, name: true },
      orderBy: { name: "asc" },
    }),
    getAttendance(user.id, now),
  ]);

  // New store selections belong to the large picture on the dashboard.
  // The legacy account-avatar field is only a read fallback for older purchases.
  const selectedImageId = account?.equippedDashboardImageId ?? account?.equippedAvatarItemId;
  const selectedStoreItemPromise = selectedImageId
    ? prisma.storeItem.findUnique({
        where: { id: selectedImageId },
        select: { category: true, isConsumable: true, imageKey: true, name: true, metadata: true },
      })
    : Promise.resolve(null);

  const weakSubjectIds = Array.from(
    attempts.reduce((subjects, attempt) => {
      if (attempt.mode === "PRACTICE") return subjects;
      const ratio = attempt.maxScore > 0 ? attempt.score / attempt.maxScore : 0;
      if (ratio < 0.75) subjects.add(attempt.exam.subjectId);
      return subjects;
    }, new Set<string>()),
  );

  const attemptedExamIds = attempts.map((attempt) => attempt.examId);
  const personalizedExamsPromise = attempts.length
    ? prisma.exam.findMany({
        where: {
          isPublished: true,
          ownerId: null,
          id: { notIn: attemptedExamIds },
          ...(weakSubjectIds.length ? { subjectId: { in: weakSubjectIds } } : {}),
        },
        select: { id: true, title: true, durationMinutes: true, type: true, subject: { select: { name: true } } },
        orderBy: [{ createdAt: "desc" }],
        take: 4,
      })
    : [];

  const rankingAttemptWhere = attempts.length
    ? {
        status: "SUBMITTED" as const,
        mode: "MOCK",
        submittedAt: { not: null },
        exam: {
          ownerId: null,
          subjectId: {
            in: weakSubjectIds.length
              ? weakSubjectIds
              : Array.from(new Set(attempts.map((attempt) => attempt.exam.subjectId))),
          },
          educationLevel: {
            in: Array.from(new Set(attempts.map((attempt) => attempt.exam.educationLevel).filter(Boolean))) as NonNullable<
              (typeof attempts)[number]["exam"]["educationLevel"]
            >[],
          },
        },
      }
    : {
        status: "SUBMITTED" as const,
        mode: "MOCK",
        submittedAt: { not: null },
        exam: { educationLevel: "THPTQG" as const, ownerId: null },
      };

  const rankingAttemptsPromise = prisma.attempt.findMany({
    where: rankingAttemptWhere,
    select: { userId: true, score: true, maxScore: true, durationSeconds: true, user: { select: { name: true } } },
    orderBy: { submittedAt: "desc" },
    take: 500,
  });

  const recommendationsPromise = Promise.resolve(personalizedExamsPromise).then(async (personalizedExams) => {
    const fallbackExamLimit = Math.max(0, 4 - personalizedExams.length);
    const fallbackExams = fallbackExamLimit
      ? await prisma.exam.findMany({
          where: {
            isPublished: true,
            ownerId: null,
            id: { notIn: [...attemptedExamIds, ...personalizedExams.map((exam) => exam.id)] },
            educationLevel: "THPTQG",
          },
          select: { id: true, title: true, durationMinutes: true, type: true, subject: { select: { name: true } } },
          orderBy: [{ createdAt: "desc" }],
          take: fallbackExamLimit,
        })
      : [];
    return [...personalizedExams, ...fallbackExams];
  });

  const [rankingAttempts, selectedStoreItem, recommendedExams] = await Promise.all([
    rankingAttemptsPromise, selectedStoreItemPromise, recommendationsPromise,
  ]);
  const equippedDashboardImage = selectedStoreItem && equipmentSlotFor(selectedStoreItem) === "avatar" ? selectedStoreItem : null;

  const bestByUser = new Map<string, { name: string; score: number; durationSeconds: number }>();
  for (const attempt of rankingAttempts) {
    const score = attempt.maxScore > 0 ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;
    const previous = bestByUser.get(attempt.userId);
    if (!previous || score > previous.score || (score === previous.score && attempt.durationSeconds < previous.durationSeconds)) {
      bestByUser.set(attempt.userId, {
        name: attempt.user.name ?? "Học sinh Educhi",
        score,
        durationSeconds: attempt.durationSeconds,
      });
    }
  }

  const dashboardRankings = [...bestByUser.values()]
    .sort((first, second) => second.score - first.score || first.durationSeconds - second.durationSeconds)
    .slice(0, 5)
    .map((item, index) => ({ rank: index + 1, name: item.name, score: item.score }));
  const rankingScope = attempts.length ? "Cá nhân hóa" : "THPTQG · Tất cả môn";

  const hour = now.getHours();
  const greeting = hour < 11 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  const firstName = user.name?.trim().split(/\s+/).at(-1) ?? "bạn";
  const continueLearning = inProgressAttempt
    ? { title: inProgressAttempt.exam.title, href: `/attempts/${inProgressAttempt.id}` }
    : { title: "Tìm đề luyện tập", href: "/exams" };

  return (
    <StudentDashboard
      key={profile?.grade ?? "no-profile-grade"}
      defaultGrade={profile?.grade ?? null}
      firstName={firstName}
      greeting={greeting}
      dashboardImageKey={equippedDashboardImage?.imageKey ?? null}
      dashboardUploadedImage={equippedDashboardImage?.metadata && typeof equippedDashboardImage.metadata === "object" && !Array.isArray(equippedDashboardImage.metadata)
        ? String((equippedDashboardImage.metadata as Record<string, unknown>).imageFile ?? "") : null}
      dashboardImageName={equippedDashboardImage?.name ?? null}
      attendance={attendance}
      continueLearning={continueLearning}
      subjects={subjects}
      exams={recommendedExams.map((exam) => ({
        id: exam.id,
        title: exam.title,
        subject: exam.subject.name,
        durationMinutes: exam.durationMinutes,
        type: exam.type,
      }))}
      rankingScope={rankingScope}
      rankings={dashboardRankings}
    />
  );
}
