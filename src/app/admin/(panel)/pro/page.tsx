import Link from "next/link";
import { CreditCard, ReceiptText, ShieldCheck } from "lucide-react";
import { clsx } from "clsx";
import { PlanManager } from "@/components/admin/plan-manager";
import { PaymentManager } from "@/components/admin/payment-manager";
import { SubscriptionOverview } from "@/components/admin/subscription-overview";

const tabs = [
  { key: "subscriptions", label: "Theo dõi Pro", description: "Gói đang hoạt động và hết hạn", Icon: ShieldCheck },
  { key: "plans", label: "Gói thành viên", description: "Giá, thời hạn và quyền lợi", Icon: CreditCard },
  { key: "payments", label: "Thanh toán", description: "Giao dịch và đối soát", Icon: ReceiptText },
] as const;

export default async function AdminProPage({ searchParams }: {
  searchParams: Promise<{ tab?: string | string[]; q?: string | string[]; status?: string | string[]; page?: string | string[] }>;
}) {
  const params = await searchParams;
  const requested = params.tab;
  const active = tabs.find((tab) => tab.key === requested)?.key ?? "subscriptions";

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:py-12">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-orange-500">VIP Educhi</p>
        <h1 className="mt-2 text-3xl font-black text-ink sm:text-4xl">Theo dõi Pro</h1>
        <p className="mt-2 text-sm font-medium leading-6 text-ink/65">Quản lý gói thành viên, thuê bao và thanh toán trong một khu vực.</p>
      </header>
      <nav aria-label="Quản lý Pro" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tabs.map(({ key, label, description, Icon }) => (
          <Link key={key} href={key === "subscriptions" ? "/admin/pro" : "/admin/pro?tab=" + key}
            aria-current={active === key ? "page" : undefined}
            className={clsx("flex items-center gap-3 rounded-2xl border p-3 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500",
              active === key ? "border-orange-400 bg-orange-50 text-orange-700" : "border-ink/10 bg-white text-slate-700 hover:border-orange-300")}>
            <Icon className="h-5 w-5 shrink-0" />
            <span className="min-w-0"><strong className="block text-sm font-black">{label}</strong><small className="block text-xs opacity-80">{description}</small></span>
          </Link>
        ))}
      </nav>
      {active === "plans" ? (
        <section aria-label="Gói thành viên" className="space-y-4">
          <p className="text-sm text-ink/65">Tạo và chỉnh sửa giá bán, thời hạn và quyền lợi VIP. Gói mở bán sẽ hiển thị trên trang VIP.</p>
          <PlanManager />
        </section>
      ) : active === "payments" ? (
        <section aria-label="Thanh toán" className="space-y-4">
          <p className="text-sm text-ink/65">Kiểm tra mã chuyển khoản, học viên, gói và số tiền; đối soát giao dịch để kích hoạt VIP.</p>
          <PaymentManager />
        </section>
      ) : (
        <section aria-label="Theo dõi Pro" className="space-y-4">
          <p className="text-sm text-ink/65">Theo dõi thuê bao; chỉ kích hoạt gói sau khi giao dịch đã được đối soát.</p>
          <SubscriptionOverview query={params.q} status={params.status} page={params.page} />
        </section>
      )}
    </main>
  );
}
