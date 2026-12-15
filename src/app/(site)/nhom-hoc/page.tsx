import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { StudyGroupsHub } from "@/components/study-groups-hub";

import { groupInvitePath, parseGroupInvite } from "@/lib/group-invite";

export default async function StudyGroupsPage({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) {
  const { invite } = await searchParams;
  const code = typeof invite === "string" ? parseGroupInvite(invite, "https://educhi.xyz") : null;
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=" + encodeURIComponent(code ? groupInvitePath(code) : "/nhom-hoc"));

  const memberships = await prisma.studyGroupMember.findMany({
    where: { userId: user.id },
    include: {
      group: {
        select: {
          id: true, name: true, ownerId: true,
          _count: { select: { members: true, exams: true } },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  return (
    <StudyGroupsHub key={code ?? "groups"} initialInvite={code ? new URL(groupInvitePath(code), process.env.NEXTAUTH_URL || "https://educhi.xyz").href : ""}
      groups={memberships.map(({ group }) => ({
        id: group.id,
        name: group.name,
        isOwner: group.ownerId === user.id,
        members: group._count.members,
        exams: group._count.exams,
      }))}
    />
  );
}
