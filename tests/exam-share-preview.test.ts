import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { examSharePreview, renderExamShareHtml, type ExamSharePreviewSource } from "../src/lib/exam-share-preview";

const exam: ExamSharePreviewSource = {
  title: "Đề Toán 11", code: "USER-123", ownerId: "owner", shareMode: "PUBLIC",
  isPublished: true, durationMinutes: 45, _count: { questions: 30 },
};
const token = "fbb858f63304348b3c4ff753b24899da";

describe("shared exam preview", () => {
  it("shows actual public title, count and duration in initial HTML", () => {
    const html = renderExamShareHtml(examSharePreview(exam), "https://educhi.xyz", token);
    assert.match(html, /property="og:title" content="Đề Toán 11"/);
    assert.match(html, /30 câu hỏi · 45 phút/);
    assert.ok(html.includes("https://educhi.xyz/exams/share/" + token));
    assert.ok(html.includes("callbackUrl=%2Fexams%2Fshare%2F" + token));
    assert.ok(html.includes('property="og:image" content="https://educhi.xyz/brand/'));
  });
  it("does not disclose password, restricted, unpublished or orphaned personal metadata", () => {
    const privateExams: ExamSharePreviewSource[] = [
      { ...exam, shareMode: "PASSWORD" }, { ...exam, shareMode: "RESTRICTED" },
      { ...exam, isPublished: false }, { ...exam, ownerId: null },
    ];
    for (const privateExam of privateExams) {
      const html = renderExamShareHtml(examSharePreview(privateExam), "https://educhi.xyz", token);
      assert.ok(!html.includes(exam.title));
      assert.ok(!html.includes("30 câu hỏi"));
      assert.ok(!html.includes("45 phút"));
    }
  });
  it("shows published system exam metadata", () => {
    assert.equal(examSharePreview({ ...exam, code: "SYSTEM-1", ownerId: null, shareMode: "RESTRICTED" }).title, exam.title);
  });
  it("escapes untrusted exam titles in HTML and Open Graph attributes", () => {
    const title = 'Toán "><script>alert(1)</script>&';
    const html = renderExamShareHtml(examSharePreview({ ...exam, title }), "https://educhi.xyz", token);
    assert.ok(!html.includes("<script>"));
    assert.ok(html.includes("&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&amp;"));
  });
});
