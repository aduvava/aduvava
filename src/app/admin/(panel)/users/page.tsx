import Link from "next/link";
import { AdminCatalogManager } from "@/components/admin/admin-catalog-manager";
import { requireAdmin } from "@/lib/api";
import { prisma } from "@/lib/db";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ profilePage?: string | string[] }> }) {
  await requireAdmin();
  const params = await searchParams;
  const parsed = typeof params.profilePage === "string" ? Number(params.profilePage) : 1;
  const requested = Number.isSafeInteger(parsed) ? Math.max(1, Math.min(100000, parsed)) : 1;
  const pageSize = 30;
  const [total, groups] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.studentProfile.groupBy({
      by: ["grade"],
      where: { user: { role: "STUDENT" }, AND: [
        { grade: { not: null } }, { grade: { not: "" } },
        { school: { not: null } }, { school: { not: "" } },
      ] },
      _count: { _all: true },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requested, totalPages);
  const profiles = await prisma.user.findMany({
    where: { role: "STUDENT" },
    select: { id: true, name: true, email: true, profile: { select: { grade: true, school: true, updatedAt: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize, take: pageSize,
  });
  const completedCount = groups.reduce((sum, group) => sum + group._count._all, 0);
  const gradeStats = groups.reduce<Record<string, number>>((stats, group) => {
    const grade = group.grade?.trim() || "Chưa nhập lớp";
    stats[grade] = (stats[grade] ?? 0) + group._count._all;
    return stats;
  }, {});

  return (
    <main className="mx-auto max-w-7xl px-4 py-16 md:px-6">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-orange-500">Quản trị Educhi</p>
      <h1 className="mt-3 text-4xl font-black text-slate-950">Admin · Người dùng</h1>

      <div className="mt-6"><AdminCatalogManager resource="users" /></div>

      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <article className="rounded-[1.75rem] border border-orange-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-extrabold text-slate-500">Tổng học sinh</p>
          <p className="mt-2 text-3xl font-black text-slate-950">{total}</p>
        </article>
        <article className="rounded-[1.75rem] border border-orange-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-extrabold text-slate-500">Đã điền hồ sơ</p>
          <p className="mt-2 text-3xl font-black text-orange-600">{completedCount}</p>
        </article>
        <article className="rounded-[1.75rem] border border-orange-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-extrabold text-slate-500">Tỉ lệ hoàn thiện</p>
          <p className="mt-2 text-3xl font-black text-slate-950">{total ? Math.round((completedCount / total) * 100) : 0}%</p>
        </article>
      </section>

      <section id="thong-ke-ho-so" className="mt-6 scroll-mt-24 rounded-[1.75rem] border border-orange-100 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-2xl font-black text-slate-950">Thống kê thông tin cá nhân</h2>
            <p className="mt-1 text-sm font-semibold text-slate-500">Dữ liệu lấy từ form trong menu avatar của học sinh.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(gradeStats).map(([grade, count]) => (
              <span key={grade} className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-black text-orange-600">
                {grade}: {count}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-100">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Học sinh</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Lớp</th>
                <th className="px-4 py-3">Trường</th>
                <th className="px-4 py-3">Cập nhật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profiles.map((user) => (
                <tr key={user.id} className="align-top">
                  <td className="px-4 py-4 font-black text-slate-900">{user.name ?? "Chưa đặt tên"}</td>
                  <td className="px-4 py-4 text-slate-500">{user.email}</td>
                  <td className="px-4 py-4 font-semibold text-slate-700">{user.profile?.grade || "-"}</td>
                  <td className="px-4 py-4 text-slate-600">{user.profile?.school || "-"}</td>
                  <td className="px-4 py-4 text-slate-500">{user.profile?.updatedAt ? formatDate(user.profile.updatedAt) : "-"}</td>
                </tr>
              ))}
              {!profiles.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center font-semibold text-slate-500">
                    Chưa có học sinh nào.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <span>Trang {page}/{totalPages} · {total} học sinh</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={"/admin/users?profilePage=" + (page - 1) + "#thong-ke-ho-so"} className="rounded-lg border px-3 py-2 font-bold">Trang trước</Link>}
            {page < totalPages && <Link href={"/admin/users?profilePage=" + (page + 1) + "#thong-ke-ho-so"} className="rounded-lg border px-3 py-2 font-bold">Trang sau</Link>}
          </div>
        </div>
      </section>

    </main>
  );
}
