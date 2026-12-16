import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { SubjectLearningDetail } from "@/components/subject-learning-detail";
import { getDashboardSubjects } from "@/lib/dashboard-subjects";
import { isEnglishSubject, parseVocabulary } from "@/lib/vocabulary";
import { getCurrentUser } from "@/lib/auth";
import { hasActiveSubscription } from "@/lib/access";

type SubjectPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ level?: string; grade?: string }>;
};

const levelLabels: Record<string, string> = {
  secondary: "Trung học cơ sở",
  "high-school": "Trung học phổ thông",
  "grade-10": "Ôn thi vào 10",
  "national-exam": "Ôn thi THPTQG",
};

const educationLevelByQuery: Record<string, "THCS" | "THPT" | "EXAM_10" | "THPTQG"> = {
  secondary: "THCS",
  "high-school": "THPT",
  "grade-10": "EXAM_10",
  "national-exam": "THPTQG",
};

export default async function SubjectPage({ params, searchParams }: SubjectPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const requestedEducationLevel = query.level ? educationLevelByQuery[query.level] : undefined;
  // Dashboard uses "Môn thi" for both national-exam selectors. Resolve this
  // to the corresponding chapter grade so students see uploaded lessons.
  const requestedGrade = query.grade === "Môn thi" && requestedEducationLevel === "EXAM_10"
    ? "Ôn thi vào 10"
    : query.grade === "Môn thi" && requestedEducationLevel === "THPTQG"
      ? "Ôn thi THPTQG"
      : query.grade;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [databaseSubject, allSubjects] = await Promise.all([
    prisma.subject.findUnique({
      where: { slug },
      include: {
        topics: {
          include: { _count: { select: { questions: true } } },
          orderBy: { name: "asc" },
        },
        theoryChapters: {
          where: {
            isPublished: true,
            AND: [
              requestedEducationLevel
                ? { OR: [{ educationLevel: requestedEducationLevel }, { educationLevel: null }] }
                : {},
              requestedGrade ? { OR: [{ grade: requestedGrade }, { grade: null }] } : {},
            ],
          },
          include: {
            lessons: {
              where: { isPublished: true },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            },
          },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        },
        exams: {
          where: {
            isPublished: true,
            ownerId: null,
            AND: [
              requestedEducationLevel === "THPTQG"
                ? { educationLevel: "THPTQG" as const }
                : requestedEducationLevel
                  ? { OR: [{ educationLevel: requestedEducationLevel }, { educationLevel: null }] }
                  : {},
              // Old unclassified exams stay visible until Admin assigns a class.
              // Corrected exams appear only under the selected class.
              requestedGrade ? { OR: [{ grade: requestedGrade }, { grade: null }] } : {},
            ],
          },
          include: {
            _count: { select: { questions: true, attempts: true } },
            attempts: {
              where: { status: "SUBMITTED", submittedAt: { gte: weekAgo } },
              select: { id: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        },
      },
    }),
    prisma.subject.findMany({
      include: { _count: { select: { exams: { where: { isPublished: true, ownerId: null } }, theoryChapters: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!databaseSubject) notFound();

  const theoryChapters = databaseSubject.theoryChapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    description: chapter.description,
    lessons: chapter.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      href: `/theory/${lesson.id}`,
    })),
  }));
  const theoryLessonCount = databaseSubject.theoryChapters.reduce(
    (total, chapter) => total + chapter.lessons.length,
    0,
  );
  const units = databaseSubject.topics.length
    ? [{ title: "Chuyên đề", lessons: databaseSubject.topics.map((topic) => topic.name) }]
    : [];
  const visibleSubjects = requestedEducationLevel && query.level
    ? getDashboardSubjects(allSubjects, query.level)
    : allSubjects;
  // A direct URL must not bypass the study-level catalog shown on the dashboard.
  if (requestedEducationLevel && !visibleSubjects.some((item) => item.slug === databaseSubject.slug)) {
    notFound();
  }
  const displaySubjectName = visibleSubjects.find((item) => item.slug === databaseSubject.slug)?.name
    ?? databaseSubject.name;
  const english = isEnglishSubject(databaseSubject.name, databaseSubject.slug);
  // Never serialize unpublished or subscription-only lesson contents to unauthorized users.
  const viewer = english ? await getCurrentUser() : null;
  const canReadPro = viewer ? await hasActiveSubscription(viewer.id) : false;
  const vocabularyLessons = english && viewer ? databaseSubject.theoryChapters.flatMap(chapter =>
    chapter.lessons.filter(lesson => lesson.accessLevel === "FREE" || canReadPro).flatMap(lesson => {
      const words = parseVocabulary(lesson.content);
      return words.length ? [{ id: lesson.id, title: lesson.title, chapterId: chapter.id, chapter: chapter.title, words }] : [];
    }),
  ) : [];
  const subjectItems = visibleSubjects.map((item) => ({
    slug: item.slug,
    name: item.name,
    shortName: item.name,
    accent: "from-orange-500 to-amber-400",
    icon: item.icon,
    lessonCount: item._count.theoryChapters,
    examCount: item._count.exams,
  }));
  const hotExams = databaseSubject.exams.map((exam) => ({
    id: exam.id,
    title: exam.title,
    contentMode: exam.contentMode,
    href: `/exams/${exam.id}`,
    durationMinutes: exam.durationMinutes,
    questionCount: exam._count.questions,
    attemptCount: exam._count.attempts,
    weeklyParticipants: exam.attempts.length,
  }));

  const context = new URLSearchParams();
  if (query.level) context.set("level", query.level);
  if (query.grade) context.set("grade", query.grade);

  return (
    <SubjectLearningDetail
      subject={{
        slug: databaseSubject.slug,
        name: displaySubjectName,
        shortName: displaySubjectName,
        description: databaseSubject.description,
        accent: "from-orange-500 to-amber-400",
        icon: databaseSubject.icon,
        lessonCount: theoryLessonCount,
        examCount: databaseSubject.exams.length,
        units,
        theoryChapters,
      }}
      vocabularyLessons={english ? vocabularyLessons : undefined}
      vocabularyProgressKey={viewer ? viewer.id : undefined}
      subjects={subjectItems}
      hotExams={hotExams}
      levelLabel={query.level ? levelLabels[query.level] ?? query.level : undefined}
      gradeLabel={query.grade}
      contextQuery={context.size ? `?${context.toString()}` : ""}
    />
  );
}
