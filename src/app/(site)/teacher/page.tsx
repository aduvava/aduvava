import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TeacherDashboard, type TeacherTab } from "@/components/teacher-dashboard";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TeacherClassrooms } from "@/components/teacher-classrooms";
import { hasActiveSubscription } from "@/lib/access";

export const metadata: Metadata = {
  title: "Trang chủ giáo viên | Educhi",
  description: "Quản lý lớp học, đề thi, báo cáo và tài liệu giảng dạy.",
};

const validTabs = new Set<TeacherTab>(["overview", "classes", "exams", "reports", "documents"]);

export default async function TeacherPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?role=teacher&callbackUrl=/teacher");
  if (user.role !== "TEACHER" && user.role !== "ADMIN") redirect("/dashboard");

  const params = await searchParams;
  const requestedTab = params.tab as TeacherTab | undefined;
  const initialTab = requestedTab && validTabs.has(requestedTab) ? requestedTab : "overview";

  if (initialTab === "classes") {
    const hasVip = await hasActiveSubscription(user.id);
    const rooms = await prisma.teacherClassroom.findMany({
      where: { ownerId: user.id }, orderBy: { createdAt: "desc" },
      select: { id: true, name: true, subject: true, description: true, members: { select: { status: true } }, _count: { select: { assignments: true } } },
    });
    return <div className="mx-auto min-h-screen max-w-[1440px] px-4 pb-24 sm:px-6 lg:px-8"><TeacherClassrooms hasVip={hasVip} classrooms={rooms.map(room => ({
      id: room.id, name: room.name, subject: room.subject, description: room.description,
      students: room.members.filter(member => member.status === "APPROVED").length,
      pending: room.members.filter(member => member.status === "PENDING").length, assignments: room._count.assignments,
    }))} /></div>;
  }

  const ownedExamWhere = user.role === "ADMIN" ? {} : { ownerId: user.id };
  const ownedDocumentWhere = user.role === "ADMIN" ? {} : { uploaderId: user.id };
  const [attempts, examCount, documentCount, recentExams, recentDocuments, recentClassrooms, approvedMembers] = await Promise.all([
    prisma.attempt.findMany({
      where: { exam: ownedExamWhere },
      select: { userId: true, status: true, score: true, maxScore: true, submittedAt: true },
    }),
    prisma.exam.count({ where: ownedExamWhere }),
    prisma.document.count({ where: { ...ownedDocumentWhere, status: "APPROVED" } }),
    prisma.exam.findMany({
      where: ownedExamWhere,
      include: { subject: { select: { name: true } }, _count: { select: { attempts: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.document.findMany({
      where: { ...ownedDocumentWhere, status: "APPROVED" },
      select: { id: true, title: true, subject: true, downloads: true, type: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.teacherClassroom.findMany({ where: { ownerId: user.id }, take: 4, orderBy: { createdAt: "desc" }, select: { id: true, name: true, subject: true, description: true, members: { where: { status: "APPROVED" }, select: { id: true } } } }),
    prisma.classroomMembership.findMany({ where: { status: "APPROVED", classroom: { ownerId: user.id } }, distinct: ["userId"], select: { userId: true } }),
  ]);
  const submittedAttempts = attempts.filter((attempt) => attempt.status === "SUBMITTED");
  const studentCount = approvedMembers.length;
  const submittedCount = submittedAttempts.length;
  const averageScore = submittedAttempts.length
    ? submittedAttempts.reduce(
        (total, attempt) => total + (attempt.maxScore > 0 ? (attempt.score / attempt.maxScore) * 10 : 0),
        0,
      ) / submittedAttempts.length
    : 0;
  const completionRate = attempts.length ? Math.round((submittedCount / attempts.length) * 100) : 0;
  const monday = new Date();
  const currentDay = monday.getUTCDay() || 7;
  monday.setUTCDate(monday.getUTCDate() - currentDay + 1);
  monday.setUTCHours(0, 0, 0, 0);
  const weeklySubmissions = Array.from({ length: 7 }, (_, index) => {
    const start = new Date(monday);
    start.setUTCDate(monday.getUTCDate() + index);
    const end = new Date(start);
    end.setUTCDate(start.getUTCDate() + 1);
    return submittedAttempts.filter(
      (attempt) => attempt.submittedAt && attempt.submittedAt >= start && attempt.submittedAt < end,
    ).length;
  });

  return (
    <TeacherDashboard
      initialTab={initialTab}
      teacherName={user.name ?? "Giáo viên Educhi"}
      classrooms={recentClassrooms.map(room => ({ id: room.id, name: room.name, subject: room.subject, students: room.members.length }))}
      stats={{ studentCount, examCount, submittedCount, documentCount }}
      report={{ averageScore, completionRate, activeStudents: studentCount, weeklySubmissions }}
      exams={recentExams.map((exam) => ({
        id: exam.id,
        title: exam.title,
        subject: exam.subject.name,
        duration: exam.durationMinutes,
        submissions: exam._count.attempts,
        published: exam.isPublished,
      }))}
      documents={recentDocuments.map((document) => ({
        id: document.id,
        title: document.title,
        subject: document.subject,
        downloads: document.downloads,
        type: document.type,
      }))}
    />
  );
}
