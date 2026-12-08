import Link from "next/link";
import { CreateClassroom } from "@/components/classroom-controls";
import { classroomStudentLimit } from "@/lib/classroom-policy";

export type TeacherClassroomCard = { id: string; name: string; subject: string; description: string; students: number; pending: number; assignments: number };

export function TeacherClassrooms({ classrooms, hasVip }: { classrooms: TeacherClassroomCard[]; hasVip: boolean }) {
  return <section className="mt-7">
    <h1 className="text-3xl font-black text-slate-950">Lớp học</h1>
    <p className="mb-4 mt-2 text-sm text-slate-600">Tạo lớp, gửi link mời, duyệt học sinh và theo dõi điểm bài tập.</p>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-100 bg-orange-50 p-4 text-sm"><div><strong>{hasVip ? "Giáo viên VIP" : "Gói miễn phí"}</strong><p className="mt-1 text-slate-600">{hasVip ? "Tối đa 500 học sinh mỗi lớp (giới hạn kỹ thuật)." : "Tạo lớp miễn phí, tối đa 5 học sinh mỗi lớp. Nâng VIP để mở rộng lớp."}</p></div>{!hasVip && <Link href="/vip" className="rounded-xl bg-orange-500 px-4 py-2 font-bold text-white">Nâng cấp VIP</Link>}</div>
    <CreateClassroom />
    <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {classrooms.map(room => <Link key={room.id} href={"/classes/" + room.id} className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm hover:border-orange-400">
        <span className="text-xs font-bold text-orange-600">{room.subject}</span>
        <h2 className="mt-2 text-xl font-black text-slate-950 break-words">{room.name}</h2>
        <p className="mt-2 break-words text-sm text-slate-600">{room.description}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-lg bg-slate-100 px-2 py-1">{room.students}/{classroomStudentLimit(hasVip)} học sinh</span><span className="rounded-lg bg-orange-100 px-2 py-1 text-orange-700">{room.pending} chờ duyệt</span><span className="rounded-lg bg-slate-100 px-2 py-1">{room.assignments} bài tập</span></div>
        <p className="mt-4 text-sm font-bold text-orange-600">Mở lớp học →</p>
      </Link>)}
    </div>
    {!classrooms.length && <p className="mt-5 rounded-2xl border border-dashed border-orange-200 bg-white p-8 text-center text-sm text-slate-500">Bạn chưa có lớp nào. Hãy tạo lớp học đầu tiên.</p>}
  </section>;
}
