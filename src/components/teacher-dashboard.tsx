"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  GraduationCap,
  MessageCircleMore,
  Plus,
  School,
  TrendingUp,
  Upload,
  Users,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import type { LucideIcon } from "lucide-react";


export type TeacherTab = "overview" | "classes" | "exams" | "reports" | "documents";

type TeacherDashboardProps = {
  initialTab: TeacherTab;
  teacherName: string;
  classrooms: { id: string; name: string; subject: string; students: number }[];
  stats: {
    studentCount: number;
    examCount: number;
    submittedCount: number;
    documentCount: number;
  };
  report: {
    averageScore: number;
    completionRate: number;
    activeStudents: number;
    weeklySubmissions: number[];
  };
  exams: {
    id: string;
    title: string;
    subject: string;
    duration: number;
    submissions: number;
    published: boolean;
  }[];
  documents: {
    id: string;
    title: string;
    subject: string;
    downloads: number;
    type: string;
  }[];
};

type Reminder = {
  id: number;
  title: string;
  classroom: string;
  due: string;
  status: "DUE" | "UPCOMING" | "DONE";
};

function EmptyMessage({ text }: { text: string }) {
  return <p className="rounded-2xl bg-slate-50 px-5 py-8 text-center text-sm font-semibold text-slate-500">{text}</p>;
}

export function TeacherDashboard({ initialTab, teacherName, stats, report, exams, documents, classrooms }: TeacherDashboardProps) {
  const tab = initialTab;
  const [toast, setToast] = useState("");
  const [reminders, setReminders] = useState<Reminder[]>([]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2500);
  }

  function addReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const classroom = String(form.get("classroom") ?? "").trim();
    const due = String(form.get("due") ?? "").trim();

    if (!title || !due) {
      notify("Vui lòng nhập nội dung và thời hạn nhắc.");
      return;
    }

    setReminders((items) => [
      { id: Date.now(), title, classroom: classroom || "Không gắn lớp", due, status: "UPCOMING" },
      ...items,
    ]);
    event.currentTarget.reset();
    notify("Đã thêm lịch nhắc cho giáo viên.");
  }

  function completeReminder(id: number) {
    setReminders((items) => items.map((item) => (item.id === id ? { ...item, status: "DONE" } : item)));
    notify("Đã đánh dấu hoàn thành nhắc việc.");
  }

  const overviewCards: { label: string; value: number; Icon: LucideIcon; color: string }[] = [
    { label: "Học sinh", value: stats.studentCount, Icon: Users, color: "bg-blue-50 text-blue-600" },
    { label: "Đề thi", value: stats.examCount, Icon: BookOpenCheck, color: "bg-orange-50 text-orange-600" },
    { label: "Lượt nộp bài", value: stats.submittedCount, Icon: CheckCircle2, color: "bg-emerald-50 text-emerald-600" },
    { label: "Tài liệu", value: stats.documentCount, Icon: FileText, color: "bg-violet-50 text-violet-600" },
  ];

  const reportCards: { label: string; value: string; Icon: LucideIcon }[] = [
    { label: "Điểm trung bình", value: report.averageScore.toFixed(1), Icon: TrendingUp },
    { label: "Tỷ lệ hoàn thành", value: `${report.completionRate}%`, Icon: CheckCircle2 },
    { label: "Học sinh hoạt động", value: String(report.activeStudents), Icon: GraduationCap },
  ];
  const maxWeeklySubmissions = Math.max(...report.weeklySubmissions, 1);
  const reportBars = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day, index) => ({
    day,
    value: report.weeklySubmissions[index] ?? 0,
  }));

  return (
    <div className="teacher-dashboard min-h-screen bg-orange-50/40 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6 lg:px-8">
        {tab === "overview" ? (
          <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-orange-500">Không gian giáo viên</p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                Xin chào, {teacherName}
              </h1>
              <p className="mt-2 text-sm text-slate-500">Quản lý hoạt động giảng dạy tại một nơi.</p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => notify("Bạn không có thông báo mới.")}
                className="relative grid h-12 w-12 place-items-center rounded-2xl border border-orange-100 bg-white text-slate-500 shadow-sm"
              >
                <Bell className="h-5 w-5" />
              </button>
            </div>
          </header>
        ) : null}

        {tab === "overview" ? (
          <>
            <section className="mt-7 grid gap-4 md:grid-cols-4">
              {overviewCards.map(({ label, value, Icon, color }) => (
                <article key={label} className="rounded-[1.5rem] border border-orange-100 bg-white p-4 shadow-sm">
                  <span className={clsx("grid h-10 w-10 place-items-center rounded-xl", color)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <p className="mt-4 text-sm font-extrabold text-slate-500">{label}</p>
                  <p className="mt-1 text-3xl font-black text-slate-950">{value.toLocaleString("vi-VN")}</p>
                </article>
              ))}
            </section>

            <section className="mt-7 grid items-start gap-6 lg:grid-cols-[1.4fr_0.8fr]">
              <div className="rounded-[2rem] border border-orange-100 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black text-slate-950">Lớp học gần đây</h2>
                  <Link href="/teacher?tab=classes" className="text-sm font-extrabold text-orange-600">
                    Xem tất cả
                  </Link>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {classrooms.slice(0, 4).map((classroom) => (
                    <Link key={classroom.id} href={`/classes/${classroom.id}`} className="rounded-2xl bg-slate-50 p-5 transition hover:bg-orange-50">
                      <div className="flex items-start justify-between gap-3">
                        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-orange-500">
                          <School className="h-5 w-5" />
                        </span>
                      </div>
                      <h3 className="mt-4 font-black text-slate-900">{classroom.name}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {classroom.students} học sinh · {classroom.subject}
                      </p>
                    </Link>
                  ))}
                  {!classrooms.length ? <EmptyMessage text="Chưa có lớp học trong database." /> : null}
                </div>
              </div>
              <aside className="rounded-[2rem] border border-orange-100 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-orange-500">Lịch nhắc</p>
                    <h2 className="mt-1 text-xl font-black text-slate-950">Nhắc việc giáo viên</h2>
                  </div>
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-orange-50 text-orange-500">
                    <BellRing className="h-5 w-5" />
                  </span>
                </div>

                <form onSubmit={addReminder} className="mt-5 rounded-3xl border border-orange-100 bg-orange-50/50 p-4">
                  <label className="block">
                    <span className="text-xs font-black uppercase text-slate-500">Nội dung nhắc</span>
                    <input name="title" placeholder="Ví dụ: Nhắc chấm bài kiểm tra" className="mt-2 h-11 w-full rounded-2xl border border-orange-100 bg-white px-4 text-sm font-semibold text-slate-800 outline-none focus:border-orange-300" />
                  </label>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    <label>
                      <span className="text-xs font-black uppercase text-slate-500">Lớp liên quan</span>
                      <input name="classroom" placeholder="Tên lớp" className="mt-2 h-11 w-full rounded-2xl border border-orange-100 bg-white px-4 text-sm font-semibold text-slate-800 outline-none focus:border-orange-300" />
                    </label>
                    <label>
                      <span className="text-xs font-black uppercase text-slate-500">Thời hạn</span>
                      <input name="due" placeholder="Hôm nay, 20:00" className="mt-2 h-11 w-full rounded-2xl border border-orange-100 bg-white px-4 text-sm font-semibold text-slate-800 outline-none focus:border-orange-300" />
                    </label>
                  </div>
                  <button type="submit" className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-orange-600">
                    <Plus className="h-4 w-4" /> Thêm lịch nhắc
                  </button>
                </form>

                <div className="mt-5 space-y-3">
                  {reminders.map((reminder) => (
                    <div key={reminder.id} className={clsx("flex items-center gap-3 rounded-2xl p-4", reminder.status === "DONE" ? "bg-emerald-50" : reminder.status === "DUE" ? "bg-orange-50" : "bg-slate-50")}>
                      <span className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-full", reminder.status === "DONE" ? "bg-emerald-100 text-emerald-600" : reminder.status === "DUE" ? "bg-orange-100 text-orange-600" : "bg-blue-100 text-blue-600")}>
                        {reminder.status === "DONE" ? <CheckCircle2 className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <strong className={clsx("truncate text-sm", reminder.status === "DONE" ? "text-slate-400 line-through" : "text-slate-800")}>{reminder.title}</strong>
                          <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase", reminder.status === "DUE" ? "bg-orange-500 text-white" : reminder.status === "DONE" ? "bg-emerald-100 text-emerald-600" : "bg-blue-100 text-blue-600")}>
                            {reminder.status === "DUE" ? "Đến hạn" : reminder.status === "DONE" ? "Xong" : "Sắp tới"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-semibold text-slate-500">{reminder.classroom}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs font-bold text-slate-400">
                          <CalendarDays className="h-3.5 w-3.5" /> {reminder.due}
                        </p>
                      </div>
                      {reminder.status !== "DONE" ? (
                        <button type="button" onClick={() => completeReminder(reminder.id)} aria-label="Hoàn thành" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-400 transition hover:text-emerald-600">
                          <CheckCircle2 className="h-5 w-5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {!reminders.length ? <EmptyMessage text="Chưa có lịch nhắc nào." /> : null}
                </div>
              </aside>
            </section>
          </>
        ) : null}


        {tab === "exams" ? (
          <section className="mt-7">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-3xl font-black text-slate-950">Quản lý đề thi</h2>
              <Link href="/exams" className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-5 py-3 text-sm font-extrabold text-white">
                <FilePlus2 className="h-4 w-4" /> Tạo đề mới
              </Link>
            </div>
            <div className="mt-6 overflow-hidden rounded-[2rem] border border-orange-100 bg-white shadow-sm">
              {exams.length ? (
                exams.map((exam) => (
                  <div key={exam.id} className="flex flex-col gap-4 border-b border-slate-100 p-5 last:border-0 sm:flex-row sm:items-center">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-orange-50 text-orange-600">
                      <ClipboardList className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-black text-slate-900">{exam.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {exam.subject} · {exam.duration} phút · {exam.submissions} lượt làm
                      </p>
                    </div>
                    <span className={clsx("w-fit rounded-full px-3 py-1.5 text-[10px] font-black uppercase", exam.published ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-500")}>
                      {exam.published ? "Đã xuất bản" : "Bản nháp"}
                    </span>
                    <Link href={`/exams/${exam.id}`} className="text-sm font-extrabold text-orange-600">
                      Xem đề
                    </Link>
                  </div>
                ))
              ) : (
                <EmptyMessage text="Chưa có đề thi nào." />
              )}
            </div>
          </section>
        ) : null}

        {tab === "reports" ? (
          <section className="mt-7">
            <h2 className="text-3xl font-black text-slate-950">Báo cáo học tập</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-3">
              {reportCards.map(({ label, value, Icon }) => (
                <article key={label} className="rounded-[2rem] border border-orange-100 bg-white p-6 shadow-sm">
                  <Icon className="h-6 w-6 text-orange-500" />
                  <p className="mt-5 text-sm font-bold text-slate-500">{label}</p>
                  <p className="mt-2 text-4xl font-black text-slate-950">{value}</p>
                </article>
              ))}
            </div>
            <div className="mt-6 rounded-[2rem] border border-orange-100 bg-white p-7 shadow-sm">
              <h3 className="text-lg font-black text-slate-950">Hoạt động trong tuần</h3>
              <div className="mt-8 flex h-64 items-end justify-around gap-3 border-b border-slate-100">
                {reportBars.map(({ day, value }) => (
                  <div key={day} className="flex h-full flex-1 flex-col items-center justify-end">
                    <span className="mb-2 text-xs font-black text-orange-600">{value}</span>
                    <div className="w-full max-w-16 rounded-t-xl bg-gradient-to-t from-orange-500 to-amber-300" style={{ height: `${Math.max(value ? 8 : 0, (value / maxWeeklySubmissions) * 100)}%` }} />
                    <span className="mt-3 text-xs font-bold text-slate-400">{day}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {tab === "documents" ? (
          <section className="mt-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-3xl font-black text-slate-950">Tài liệu giảng dạy</h2>
                <p className="mt-3 flex max-w-2xl items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Tài liệu này chỉ sưu tầm, không chịu trách nhiệm về bản quyền.
                </p>
              </div>
              <Link href="/documents" className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-5 py-3 text-sm font-extrabold text-white">
                <Upload className="h-4 w-4" /> Tải tài liệu lên
              </Link>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {documents.length ? (
                documents.map((document) => (
                  <article key={document.id} className="flex items-center gap-4 rounded-[1.5rem] border border-orange-100 bg-white p-5 shadow-sm">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-black text-slate-900">{document.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {document.subject} · {document.type}
                      </p>
                    </div>
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-400">
                      <Download className="h-4 w-4" /> {document.downloads}
                    </span>
                  </article>
                ))
              ) : (
                <EmptyMessage text="Chưa có tài liệu được duyệt." />
              )}
            </div>
          </section>
        ) : null}
      </div>


      {toast ? <div className="fixed bottom-[calc(7rem+env(safe-area-inset-bottom))] left-1/2 z-[80] lg:bottom-7 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-xl">{toast}</div> : null}
      <button
        type="button"
        onClick={() => notify("Đã mở hỗ trợ dành cho giáo viên.")}
        aria-label="Hỗ trợ"
        className="fixed bottom-[calc(7.5rem+env(safe-area-inset-bottom))] right-5 z-50 lg:bottom-6 grid h-16 w-16 place-items-center rounded-full bg-orange-500 text-white shadow-[0_14px_35px_rgba(249,115,22,0.38)]"
      >
        <MessageCircleMore className="h-7 w-7" />
      </button>
    </div>
  );
}
