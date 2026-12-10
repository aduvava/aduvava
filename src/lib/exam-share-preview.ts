export type ExamSharePreviewSource = {
  title: string;
  code: string;
  ownerId: string | null;
  shareMode: "PUBLIC" | "PASSWORD" | "RESTRICTED";
  isPublished: boolean;
  durationMinutes: number;
  _count: { questions: number };
};

export function examSharePreview(exam: ExamSharePreviewSource) {
  const publicExam = exam.isPublished &&
    (exam.ownerId ? exam.shareMode === "PUBLIC" : !exam.code.startsWith("USER-"));
  return publicExam
    ? { title: exam.title, description: `${exam._count.questions} câu hỏi · ${exam.durationMinutes} phút · Luyện đề trên Educhi` }
    : { title: "Đề thi được chia sẻ trên Educhi", description: "Đăng nhập để xem và làm đề thi theo quyền được cấp." };
}

export function escapeShareHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function renderExamShareHtml(preview: { title: string; description: string }, origin: string, token: string) {
  const escape = escapeShareHtml;
  const title = escape(preview.title);
  const description = escape(preview.description);
  const sharePath = "/exams/share/" + encodeURIComponent(token);
  const url = escape(new URL(sharePath, origin).href);
  const image = escape(new URL("/brand/slowedu-mascot-transparent.png", origin).href);
  const login = escape("/login?role=student&callbackUrl=" + encodeURIComponent(sharePath));
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | Educhi</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Educhi">
<meta property="og:locale" content="vi_VN">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:alt" content="Educhi">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<style>
:root{color-scheme:light dark;font-family:system-ui,sans-serif}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:#fffaf2;color:#1e293b}
main{width:min(100%,480px);box-sizing:border-box;text-align:center;border:1px solid #fed7aa;border-radius:24px;padding:32px;background:#fff;box-shadow:0 12px 40px #9a341211;overflow-wrap:anywhere}
img{width:100px;height:100px;object-fit:contain}h1{font-size:clamp(1.4rem,5vw,2rem);line-height:1.3;margin:12px 0}p{line-height:1.6;color:#475569}
a{display:inline-block;margin-top:16px;padding:14px 22px;border-radius:14px;background:#c2410c;color:white;text-decoration:none;font-weight:700}a:focus-visible{outline:3px solid #fb923c;outline-offset:3px}
@media(prefers-color-scheme:dark){body{background:#151a24;color:#f8fafc}main{background:#202735;border-color:#714223}p{color:#cbd5e1}}
</style>
</head>
<body><main><img src="${image}" alt="Educhi"><h1>${title}</h1><p>${description}</p><a href="${login}">Đăng nhập để làm đề</a></main></body>
</html>`;
}
