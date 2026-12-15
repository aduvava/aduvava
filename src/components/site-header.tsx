import Link from "next/link";
import { NavigationPending } from "@/components/navigation-pending";
import { Bell, Crown, Search, ShieldCheck } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { resolveAccountAvatar } from "@/lib/account-avatar";
import { prisma } from "@/lib/db";
import { ButtonLink } from "@/components/ui";
import { MascotAvatar } from "@/components/mascot-avatar";
import { HeaderAccountControls } from "@/components/header-account-controls";
import { MobileSiteNavigation } from "@/components/mobile-site-navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { StudyToolsMenu } from "@/components/study-tools-menu";

const studentNav = [
  { href: "/exams", label: "Đề thi" },
  { href: "/documents", label: "Tài liệu" },
  { href: "/dich-vu", label: "Cửa hàng" },
  { href: "/leaderboard", label: "Bảng xếp hạng" },
  { href: "/classes", label: "Lớp học" },
];

const teacherNav = [
  { href: "/teacher", label: "Trang chủ" },
  { href: "/teacher?tab=classes", label: "Lớp học" },
  { href: "/exams", label: "Đề thi" },
  { href: "/documents", label: "Tài liệu" },
];

function loginHrefFor(path: string) {
  return `/login?role=student&callbackUrl=${encodeURIComponent(path)}`;
}

export async function SiteHeader() {
  const session = await getCurrentSession();
  const account = session?.user
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          role: true,
          image: true,
          exp: true,
          subscriptions: {
            where: { status: "ACTIVE", endsAt: { gt: new Date() } },
            orderBy: { endsAt: "desc" },
            take: 1,
            select: { endsAt: true },
          },
          _count: { select: { notifications: { where: { isRead: false } } } },
        },
      })
    : null;

  const initials =
    session?.user?.name
      ?.split(" ")
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() ?? "HS";
  const isTeacher = session?.user?.role === "TEACHER";
  const homeHref = isTeacher ? "/teacher" : "/dashboard";
  const nav = isTeacher ? teacherNav : studentNav;
  const vipEndsAt = account?.subscriptions[0]?.endsAt ?? null;
  const vipDaysLeft = vipEndsAt ? Math.max(1, Math.ceil((vipEndsAt.getTime() - Date.now()) / 86_400_000)) : null;

  if (!session?.user) {
    return (
      <>
      <header className="fixed inset-x-0 top-0 z-[70] border-b border-orange-100/80 bg-white/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-[64px] max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:h-[76px] lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center sm:h-12 sm:w-12">
              <MascotAvatar />
            </span>
            <span className="text-lg font-black tracking-tight text-orange-500 sm:text-2xl">Educhi</span>
          </Link>

          <nav className="intro-page-nav hidden items-center gap-5 text-sm font-bold text-slate-600">
            <Link href="/#gioi-thieu" className="whitespace-nowrap transition hover:text-orange-500">
              Giới thiệu
            </Link>
            <Link href="/#tinh-nang" className="whitespace-nowrap transition hover:text-orange-500">
              Tính năng
            </Link>
          </nav>

          <nav className="hidden items-center gap-4 text-[13px] font-bold text-slate-600 lg:flex xl:gap-5 xl:text-sm">
            {studentNav.map((item) => (
              <Link key={item.label} href={loginHrefFor(item.href)} className="whitespace-nowrap transition hover:text-orange-500">
                {item.label}
              </Link>
            ))}
          </nav>

          <ThemeToggle />
          <div className="desktop-header-actions hidden items-center gap-2 text-sm font-extrabold text-slate-600 sm:flex sm:gap-3">
            <Link href="/#gioi-thieu" className="hidden rounded-full px-4 py-2.5 transition hover:bg-orange-50 hover:text-orange-500 sm:inline-flex">
              Giới thiệu
            </Link>
            <Link href="/dich-vu" className="hidden rounded-full px-4 py-2.5 transition hover:bg-orange-50 hover:text-orange-500 sm:inline-flex">
              Cửa hàng
            </Link>
            <Link href="/#tinh-nang" className="hidden rounded-full px-4 py-2.5 transition hover:bg-orange-50 hover:text-orange-500 sm:inline-flex">
              Tính năng
            </Link>
            <Link
              href="/login?callbackUrl=/dashboard"
              className="inline-flex items-center justify-center rounded-full bg-orange-500 px-5 py-3 text-white shadow-md shadow-orange-100 transition hover:bg-orange-600"
            >
              Đăng nhập
            </Link>
          </div>
        </div>
      </header>
      <MobileSiteNavigation nav={studentNav} homeHref="/" isAuthenticated={false} />
      </>
    );
  }

  return (
    <>
    <header className="fixed inset-x-0 top-0 z-[70] border-b border-orange-100/80 bg-white/95 shadow-sm backdrop-blur-xl">
      <div className="mx-auto flex h-[64px] max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-5 sm:px-6 lg:h-[76px] lg:px-8">
        <Link href={homeHref} title="Về trang chủ" className="flex shrink-0 items-center gap-2">
          <span className="grid h-10 w-10 shrink-0 place-items-center sm:h-11 sm:w-11">
            <MascotAvatar />
          </span>
          <span className="text-lg font-black tracking-tight text-orange-500 sm:text-xl">Educhi</span>
        </Link>

        <nav className="intro-page-nav hidden items-center gap-5 text-sm font-bold text-slate-600">
          <Link href="/#gioi-thieu" className="whitespace-nowrap transition hover:text-orange-500">
            Giới thiệu
          </Link>
          <Link href="/#tinh-nang" className="whitespace-nowrap transition hover:text-orange-500">
            Tính năng
          </Link>
        </nav>

        <nav className="hidden items-center gap-3 text-[12px] font-bold text-slate-600 lg:flex xl:gap-4 xl:text-[13px] 2xl:gap-5 2xl:text-sm" aria-label="Điều hướng học tập">
          {nav.map((item) => (
            <div key={item.label} className="contents">
              <Link href={item.href} className="inline-flex items-center gap-1 whitespace-nowrap transition hover:text-orange-500">
                {item.label}<NavigationPending />
              </Link>
              {item.href === "/exams" ? <StudyToolsMenu /> : null}
            </div>
          ))}
        </nav>

        <div className="desktop-header-actions flex min-w-0 items-center justify-end gap-1 sm:gap-3">
          <div className="lg:hidden"><StudyToolsMenu compact /></div>
          <label className="hidden h-10 w-48 items-center gap-2 rounded-full bg-slate-100 px-4 2xl:flex 2xl:w-52">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              aria-label="Tìm kiếm"
              placeholder="Tìm bài học..."
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-600 outline-none placeholder:text-slate-400"
            />
          </label>
          <Link
            href="/notifications"
            aria-label="Thông báo"
            className="relative grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-orange-50 hover:text-orange-500 sm:h-10 sm:w-10"
          >
            <Bell className="h-5 w-5" />
            {account?._count.notifications ? (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-orange-500 px-1 text-[9px] font-black text-white">
                {Math.min(account._count.notifications, 9)}
              </span>
            ) : null}
          </Link>
          {session.user.role === "ADMIN" ? (
            <Link
              href="/admin"
              className="hidden h-10 shrink-0 items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 text-xs font-black text-orange-700 transition hover:border-orange-300 hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 md:inline-flex xl:text-sm"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin
            </Link>
          ) : null}
          <Link
            href="/vip"
            className="hidden h-10 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 text-xs font-black text-white shadow-[0_5px_15px_rgba(249,115,22,0.18)] transition hover:from-orange-600 hover:to-amber-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 md:inline-flex xl:text-sm"
          >
            <Crown className="h-4 w-4 fill-current" aria-hidden="true" />
            Nâng VIP
          </Link>
          <ThemeToggle />
          <HeaderAccountControls
            canUseAdmin={account?.role === "ADMIN"}
            activeRole={session.user.role}
            initialExp={account?.exp ?? 0}
            vipDaysLeft={vipDaysLeft}
            user={{
              name: session.user.name ?? "Tài khoản Educhi",
              email: session.user.email ?? "",
              image: resolveAccountAvatar(account?.image, session.user.image),
              initials,
            }}
          />
        </div>
      </div>
    </header>
    <MobileSiteNavigation nav={nav} homeHref={homeHref} isAuthenticated isAdmin={session.user.role === "ADMIN"} />
    </>
  );
}
