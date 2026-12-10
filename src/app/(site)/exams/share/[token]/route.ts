import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { examSharePreview, renderExamShareHtml } from "@/lib/exam-share-preview";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not Found", { status: 404, headers });
  const exam = await prisma.exam.findUnique({
    where: { shareToken: token },
    select: {
      id: true, title: true, code: true, ownerId: true, shareMode: true,
      isPublished: true, durationMinutes: true, _count: { select: { questions: true } },
    },
  });
  if (!exam?.isPublished || (!exam.ownerId && exam.code.startsWith("USER-"))) {
    return new Response("Not Found", { status: 404, headers });
  }
  // Preserve the original authenticated flow and exam authorization checks.
  if (await getCurrentUser()) {
    return new Response(null, {
      status: 303, headers: { ...headers, Location: "/exams/" + encodeURIComponent(exam.id) },
    });
  }
  // Same HTML for anonymous readers and crawlers, without private metadata.
  const origin = new URL(process.env.NEXTAUTH_URL || "https://educhi.xyz").origin;
  return new Response(renderExamShareHtml(examSharePreview(exam), origin, token), {
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}
