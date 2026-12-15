import Link from "next/link";
import Form from "next/form";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/api";
import { prisma } from "@/lib/db";

const filters = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang hoạt động" },
  { value: "expired", label: "Hết hạn" },
  { value: "upcoming", label: "Chưa bắt đầu" },
  { value: "cancelled", label: "Đã hủy" },
] as const;

const formatDate = (date: Date) => new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
}).format(date);
const number = (value: number) => value.toLocaleString("vi-VN");

export async function SubscriptionOverview({ query, status, page }: {
  query?: string | string[]; status?: string | string[]; page?: string | string[];
}) {
  await requireAdmin();
  const now = new Date();
  const q = typeof query === "string" ? query.trim().slice(0, 120) : "";
  const filter = filters.find((item) => item.value === status)?.value ?? "all";
  const parsed = typeof page === "string" ? Number(page) : 1;
  const requestedPage = Number.isSafeInteger(parsed) ? Math.max(1, Math.min(100000, parsed)) : 1;
  const pageSize = 25;
  const active: Prisma.SubscriptionWhereInput = { status: "ACTIVE", startsAt: { lte: now }, endsAt: { gt: now } };
  const expired: Prisma.SubscriptionWhereInput = { OR: [{ status: "EXPIRED" }, { status: "ACTIVE", endsAt: { lte: now } }] };
  const upcoming: Prisma.SubscriptionWhereInput = { status: "ACTIVE", startsAt: { gt: now }, endsAt: { gt: now } };
  const cancelled: Prisma.SubscriptionWhereInput = { status: "CANCELLED" };
  const statusWhere = { all: {}, active, expired, upcoming, cancelled }[filter];
  const where: Prisma.SubscriptionWhereInput = {
    AND: [statusWhere, ...(q ? [{ OR: [
      { user: { name: { contains: q, mode: "insensitive" as const } } },
      { user: { email: { contains: q, mode: "insensitive" as const } } },
      { plan: { name: { contains: q, mode: "insensitive" as const } } },
    ] }] : [])],
  };
  const [total, activeCount, expiredCount, upcomingCount, cancelledCount] = await prisma.$transaction([
    prisma.subscription.count({ where }),
    prisma.subscription.count({ where: active }),
    prisma.subscription.count({ where: expired }),
    prisma.subscription.count({ where: upcoming }),
    prisma.subscription.count({ where: cancelled }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(requestedPage, pages);
  const rows = await prisma.subscription.findMany({
    where, skip: (current - 1) * pageSize, take: pageSize,
    orderBy: [{ endsAt: "desc" }, { id: "desc" }],
    select: { id: true, status: true, startsAt: true, endsAt: true,
      user: { select: { name: true, email: true } },
      plan: { select: { name: true } },
    },
  });
  function href(next: number) {
    const params = new URLSearchParams({ status: filter, page: String(next) });
    if (q) params.set("q", q);
    return "/admin/pro?" + params.toString();
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Đang hoạt động", value: activeCount, tone: "text-emerald-700" },
          { label: "Hết hạn", value: expiredCount, tone: "text-amber-700" },
          { label: "Chưa bắt đầu", value: upcomingCount, tone: "text-blue-700" },
          { label: "Đã hủy", value: cancelledCount, tone: "text-slate-600" },
        ].map((item) => (
          <article key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-bold text-slate-500">{item.label}</p>
            <p className={"mt-2 text-2xl font-black " + item.tone}>{number(item.value)}</p>
          </article>
        ))}
      </div>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-black text-slate-900">Danh sách thuê bao Pro</h2><p className="mt-1 text-xs text-slate-500">{number(total)} gói phù hợp · Giờ Việt Nam</p></div>
          <Link href="/admin/users" className="rounded-xl border border-orange-200 px-3 py-2 text-xs font-bold text-orange-700">Quản lý người dùng</Link>
        </div>
        <Form action="/admin/pro" className="my-4 flex flex-wrap gap-2">
          <input name="q" defaultValue={q} maxLength={120} aria-label="Tìm thuê bao" placeholder="Tìm tên, email hoặc tên gói..." className="min-w-0 flex-1 basis-48 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900" />
          <select name="status" defaultValue={filter} aria-label="Lọc trạng thái" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900">
            {filters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <button className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-bold text-white" type="submit">Tìm kiếm</button>
          <Link href="/admin/pro" className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600">Đặt lại</Link>
        </Form>
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full min-w-[760px] text-left text-sm text-slate-800">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500">
              <tr>{["Người dùng", "Gói thành viên", "Ngày bắt đầu", "Ngày hết hạn", "Còn lại", "Trạng thái"].map((label) => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const state = row.status === "CANCELLED" ? "cancelled" : row.status === "EXPIRED" || row.endsAt <= now ? "expired" : row.startsAt > now ? "upcoming" : "active";
                const label = filters.find((item) => item.value === state)?.label;
                const tone = state === "active" ? "bg-emerald-50 text-emerald-700" : state === "expired" ? "bg-amber-50 text-amber-700" : state === "upcoming" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600";
                return <tr key={row.id}>
                  <td className="px-4 py-3"><p className="font-bold">{row.user.name || "Chưa đặt tên"}</p><p className="break-all text-xs text-slate-500">{row.user.email}</p></td>
                  <td className="px-4 py-3 font-semibold">{row.plan.name}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(row.startsAt)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(row.endsAt)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{state === "active" ? number(Math.ceil((row.endsAt.getTime() - now.getTime()) / 86400000)) + " ngày" : "—"}</td>
                  <td className="px-4 py-3"><span className={"inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold " + tone}>{label}</span></td>
                </tr>;
              })}
              {!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Không có thuê bao phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <span>Trang {current}/{pages}</span>
          <div className="flex gap-2">
            {current > 1 && <Link href={href(current - 1)} className="rounded-lg border px-3 py-2 font-bold">Trang trước</Link>}
            {current < pages && <Link href={href(current + 1)} className="rounded-lg border px-3 py-2 font-bold">Trang sau</Link>}
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Theo dõi trạng thái tại đây. Tặng VIP trong Người dùng hoặc đối soát qua tab Thanh toán.</p>
      </section>
    </div>
  );
}
