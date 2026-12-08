import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VipPricing } from "@/components/vip-pricing";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getReferralOverview } from "@/lib/referrals";

export const metadata: Metadata = {
  title: "Nạp VIP | Educhi",
  description: "VIP Educhi dành cho học sinh và giáo viên, với quyền lợi phù hợp từng vai trò.",
};

function featureList(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

export default async function VipPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login?role=student&callbackUrl=/vip");

  const [plans, activeSubscription, referralOverview] = await Promise.all([
    prisma.plan.findMany({
      where: { isActive: true },
      orderBy: [{ price: "asc" }, { createdAt: "asc" }],
    }),
    prisma.subscription.findFirst({
      where: { userId: user.id, status: "ACTIVE", startsAt: { lte: new Date() }, endsAt: { gte: new Date() } },
      include: { plan: true },
      orderBy: { endsAt: "desc" },
    }),
    getReferralOverview(user.id),
  ]);

  return (
    <VipPricing
      teacherMode={user.role === "TEACHER" || user.role === "ADMIN"}
      referralOverview={referralOverview}
      initialReferralCode={params.ref ?? ""}
      plans={plans.map((plan) => ({
        id: plan.id,
        slug: plan.slug,
        name: plan.name,
        description: plan.description,
        price: plan.price,
        interval: plan.interval,
        features: featureList(plan.features),
      }))}
      activeSubscription={activeSubscription ? {
        planName: activeSubscription.plan.name,
        endsAt: activeSubscription.endsAt.toISOString(),
      } : null}
    />
  );
}
