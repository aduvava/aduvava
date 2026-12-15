/**
 * Integration smoke test against an isolated CI PostgreSQL database and a
 * running Next.js server. Does not use production credentials or real payments.
 */
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { documentStoredPath, documentStorageDirectory } from "../src/lib/private-document-storage";
import { join } from "node:path";
import { consumeSecurityThrottle, throttleKey, TooManyRequestsError } from "../src/lib/security-throttle";
const { hasSecurityThrottleTable } = require("../scripts/public-launch-preflight.js");

const prisma = new PrismaClient();
const base = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3000";
const nonce = Math.random().toString(36).slice(2);
const password = "LocalSmokeOnly!2026-X";
const adminEmail = `smoke-admin-${nonce}@example.test`;
const studentEmail = `smoke-student-${nonce}@example.test`;
const cookies = () => new Map<string, string>();

type Jar = Map<string, string>;

function storeCookies(response: Response, jar: Jar) {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const list = headers.getSetCookie?.() ?? (response.headers.get("set-cookie") ? [response.headers.get("set-cookie")!] : []);
  for (const value of list) {
    const first = value.split(";")[0];
    const index = first.indexOf("=");
    if (index > 0) jar.set(first.slice(0, index), first.slice(index + 1));
  }
}
async function request(path: string, init: RequestInit = {}, jar?: Jar) {
  const headers = new Headers(init.headers);
  if (jar?.size) headers.set("cookie", Array.from(jar, ([name, value]) => `${name}=${value}`).join("; "));
  const response = await fetch(new URL(path, base), { ...init, headers, redirect: "manual" });
  if (jar) storeCookies(response, jar);
  return response;
}
const adminBase = process.env.SMOKE_ADMIN_BASE_URL ?? "http://127.0.0.1:4000";
async function adminRequest(path: string, init: RequestInit = {}, jar?: Jar) {
  const headers = new Headers(init.headers);
  if (jar?.size) headers.set("cookie", Array.from(jar, ([key, value]) => `${key}=${value}`).join("; "));
  const response = await fetch(new URL(path, adminBase), { ...init, headers, redirect: "manual" });
  if (jar) storeCookies(response, jar);
  return response;
}
async function postAdminForm(path: string, body: Record<string, string>, jar?: Jar, trusted = true) {
  return adminRequest(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...(trusted ? { Origin: adminBase } : {}),
    },
    body: new URLSearchParams(body).toString(),
  }, jar);
}
async function assertStatus(response: Response, expected: number, operation: string) {
  if (response.status !== expected) {
    const body = (await response.text()).slice(0, 1200);
    assert.fail(`${operation}: expected HTTP ${expected}, got ${response.status}: ${body}`);
  }
}
async function postJson(path: string, body: unknown, jar?: Jar, method = "POST") {
  return request(path, {
    method,
    headers: { "Content-Type": "application/json", Origin: new URL(base).origin },
    body: JSON.stringify(body),
  }, jar);
}
async function login(email: string, pass: string) {
  const jar = cookies();
  const tokenResponse = await request("/api/auth/csrf", {}, jar);
  await assertStatus(tokenResponse, 200, "auth csrf");
  const token = (await tokenResponse.json() as { csrfToken: string }).csrfToken;
  assert.ok(token, "missing auth CSRF token");
  const credentials = new URLSearchParams({
    csrfToken: token,
    email,
    password: pass,
    callbackUrl: `${base}/dashboard`,
    json: "true",
  });
  const callback = await request("/api/auth/callback/credentials?json=true", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: credentials.toString(),
  }, jar);
  assert.ok(callback.status >= 200 && callback.status < 400, "credentials callback failed: " + callback.status);
  const sessionResponse = await request("/api/auth/session", {}, jar);
  await assertStatus(sessionResponse, 200, "session");
  const session = await sessionResponse.json() as { user?: { email?: string; role?: string } };
  assert.equal(session.user?.email, email, "login must create authenticated user session");
  return { jar, session };
}
async function run() {
  let adminId: string | undefined;
  let studentId: string | undefined;
  let planId: string | undefined;
  let subjectId: string | undefined;
  const createdExamIds: string[] = [];
  const uploadedFiles: string[] = [];
  const createdDocumentIds: string[] = [];
  const contactEmail = `smoke-contact-${nonce}@example.test`;
  try {
    console.log("SMOKE: security headers are present on production student and Admin responses");
    const publicHome = await request("/");
    await assertStatus(publicHome, 200, "public home");
    assert.equal(publicHome.headers.get("x-content-type-options"), "nosniff");
    assert.equal(publicHome.headers.get("x-frame-options"), "DENY");
    assert.ok(publicHome.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
    assert.equal(publicHome.headers.get("referrer-policy"), "no-referrer");
    const adminLoginPage = await adminRequest("/login");
    await assertStatus(adminLoginPage, 200, "standalone admin login");
    assert.equal(adminLoginPage.headers.get("x-frame-options"), "DENY");
    assert.equal(adminLoginPage.headers.get("x-content-type-options"), "nosniff");
    assert.ok(adminLoginPage.headers.get("content-security-policy")?.includes("object-src 'none'"));

    console.log("SMOKE: public registration and auth with isolated PostgreSQL");
    const bad = await postJson("/api/auth/register", {
      name: "Tester", email: studentEmail, password, role: "TEACHER",
    });
    await assertStatus(bad, 400, "reject self-assigned teacher");

    const good = await postJson("/api/auth/register", {
      name: "Student Tester", email: studentEmail, password,
    });
    await assertStatus(good, 201, "student registration");
    const student = await prisma.user.findUniqueOrThrow({ where: { email: studentEmail } });
    studentId = student.id;
    assert.equal(student.role, "STUDENT");

    const admin = await prisma.user.create({
      data: {
        name: "Admin Tester", email: adminEmail,
        role: "ADMIN", passwordHash: await bcrypt.hash(password, 12),
      },
    });
    adminId = admin.id;
    const plan = await prisma.plan.create({
      data: { name: "Test plan", slug: `smoke-plan-${nonce}`, description: "CI only",
        price: 75000, interval: "MONTH", features: ["Sample"], isActive: true },
    });
    planId = plan.id;

    const anonAdmin = await request("/api/admin/users");
    assert.ok(anonAdmin.status === 401 || anonAdmin.status === 403 || (anonAdmin.status >= 300 && anonAdmin.status < 400),
      "anonymous user must not access admin API");

    const studentAuth = await login(studentEmail, password);
    assert.equal(studentAuth.session.user?.role, "STUDENT");
    const deniedAdmin = await request("/api/admin/users", {}, studentAuth.jar);
    assert.ok(deniedAdmin.status === 403 || (deniedAdmin.status >= 300 && deniedAdmin.status < 400),
      "student must not access admin API");

    console.log("SMOKE: profile never leaks stored password hashes");
    const profileResponse = await request("/api/profile", {}, studentAuth.jar);
    await assertStatus(profileResponse, 200, "student profile");
    const profileBody = await profileResponse.json() as { profile: Record<string, unknown> };
    assert.equal(profileBody.profile.email, studentEmail);
    assert.ok(!("passwordHash" in profileBody.profile), "never expose a bcrypt password hash");
    assert.ok(!("accounts" in profileBody.profile), "never expose OAuth credentials");

    assert.equal(await hasSecurityThrottleTable(prisma), true,
      "preflight must decode the SecurityThrottle regclass through Prisma");

    console.log("SMOKE: PostgreSQL throttle is shared and blocks concurrent attempts");
    const throttleScope = `smoke-bucket-${nonce}`.replace(/[^a-z0-9-]/g, "");
    const throttleSubject = studentEmail;
    const limits = await Promise.allSettled(
      Array.from({ length: 8 }, () => consumeSecurityThrottle(prisma, throttleScope, throttleSubject, {
        limit: 5, windowSeconds: 120,
      })),
    );
    assert.equal(limits.filter((x) => x.status === "fulfilled").length, 5);
    assert.equal(limits.filter((x) => x.status === "rejected" &&
      x.reason instanceof TooManyRequestsError).length, 3);
    assert.equal(await prisma.securityThrottle.count({ where: { key: throttleKey(throttleScope, throttleSubject) } }), 1);

    console.log("SMOKE: contact route returns HTTP 429 after its account quota");
    for (let i = 0; i < 5; i++) {
      const contact = await postJson("/api/contact", {
        name: "Contact Test", email: contactEmail, message: "A valid contact form message from integration tests",
      });
      await assertStatus(contact, i < 4 ? 201 : 429, "contact request throttle");
      if (i === 4) assert.ok(Number(contact.headers.get("retry-after")) > 0, "Retry-After required");
    }

    console.log("SMOKE: upload validates PDF bytes, not just extensions");
    const metadata = {
      title: "Tài liệu smoke kiểm thử", description: "Bản kiểm thử chữ ký tệp PDF bằng PostgreSQL",
      level: "THCS", grade: "Lớp 6", subject: "Toán", type: "FORMULA_HANDBOOK",
    };
    const makeForm = (bytes: Uint8Array) => {
      const form = new FormData();
      for (const [key, value] of Object.entries(metadata)) form.set(key, value);
      const owned = new Uint8Array(bytes.byteLength);
      owned.set(bytes);
      form.set("file", new Blob([owned.buffer as ArrayBuffer], { type: "application/pdf" }), "test.pdf");
      return form;
    };
    const rejectedFile = await request("/api/documents", {
      method: "POST", body: makeForm(new TextEncoder().encode("MZ executable with a PDF filename")),
    }, studentAuth.jar);
    await assertStatus(rejectedFile, 400, "spoofed PDF must be rejected");
    const uploaded = await request("/api/documents", {
      method: "POST", body: makeForm(new TextEncoder().encode("%PDF-1.7\\n1 0 obj\\n<<>>\\nendobj\\n%%EOF\\n")),
    }, studentAuth.jar);
    await assertStatus(uploaded, 201, "valid PDF uploaded for moderation");
    const uploadedResult = await uploaded.json() as { document: { id: string; status: string } };
    assert.equal(uploadedResult.document.status, "PENDING");
    createdDocumentIds.push(uploadedResult.document.id);
    const docRecord = await prisma.document.findUniqueOrThrow({ where: { id: uploadedResult.document.id } });
    uploadedFiles.push(docRecord.storedName);
    assert.ok(existsSync(documentStoredPath(docRecord.storedName)), "uploaded PDF must be in private storage");
    assert.ok(!existsSync(join(process.cwd(), "public", "uploads", "documents", docRecord.storedName)),
      "new upload must never exist within public assets");
    const unauthorizedDocument = await request(`/api/documents/${docRecord.id}/file`);
    // The uploader can access their own pending file. Unauthenticated access is always denied.
    assert.ok([401, 302, 307, 308].includes(unauthorizedDocument.status));

    console.log("SMOKE: checkout creates pending payment without subscription");
    const checkout = await postJson("/api/payments/checkout", { planId }, studentAuth.jar);
    await assertStatus(checkout, 201, "manual checkout");
    const result = await checkout.json() as { payment?: { id: string; status: string; amount: number } };
    assert.equal(result.payment?.status, "PENDING");
    assert.equal(result.payment?.amount, 75000);
    assert.equal(await prisma.subscription.count({ where: { userId: studentId } }), 0,
      "checkout must not grant subscription before bank reconciliation");

    const adminAuth = await login(adminEmail, password);
    assert.equal(adminAuth.session.user?.role, "ADMIN");

    console.log("SMOKE: moderation and authorized document fetch use private storage");
    const moderation = await postJson(
      `/api/admin/documents/${docRecord.id}/moderate`,
      { action: "APPROVE" }, adminAuth.jar,
    );
    await assertStatus(moderation, 200, "approve private-storage document");
    assert.equal((await prisma.document.findUniqueOrThrow({ where: { id: docRecord.id } })).status, "APPROVED");
    const authorizedPdf = await request(`/api/documents/${docRecord.id}/file`, {}, studentAuth.jar);
    await assertStatus(authorizedPdf, 200, "student reads approved private document");
    assert.ok((await authorizedPdf.arrayBuffer()).byteLength > 10);
    const previewPdf = await request(`/api/documents/${docRecord.id}/preview`, {}, studentAuth.jar);
    await assertStatus(previewPdf, 200, "preview of approved private document");
    assert.equal(previewPdf.headers.get("cache-control"), "private, no-store");

    console.log("SMOKE: exam detail and discovery are protected against answer/key leaks");
    const subject = await prisma.subject.create({
      data: { slug: `smoke-subject-${nonce}`, name: "Test subject", description: "Integration tests only", family: "THPTQG" },
    });
    subjectId = subject.id;
    const privateExam = await prisma.exam.create({
      data: {
        code: `SEC-PRIVATE-${nonce}`, slug: `smoke-private-${nonce}`,
        title: "Private exam", description: "Only owner and grantees may read",
        family: "THPTQG", type: "PRACTICE", accessLevel: "FREE",
        year: 2026, durationMinutes: 30, subjectId, ownerId: adminId,
        shareMode: "RESTRICTED", shareToken: `secret-${nonce}`,
        isPublished: true, questions: { create: [{
          type: "SINGLE_CHOICE", position: 1, prompt: "Private question?",
          points: 1, correctText: "PRIVATE-ANSWER-SECRET", explanation: "PRIVATE-SOLUTION-SECRET",
          answerOptions: { create: [
            { label: "A", content: "First", isCorrect: true },
            { label: "B", content: "Second", isCorrect: false },
          ] },
        }] },
      },
    });
    createdExamIds.push(privateExam.id);

    // User deletion must not silently convert their private exams into system exams.
    const deniedOwnerDeletion = await request(`/api/admin/users/${adminId}`,
      { method: "DELETE" }, adminAuth.jar);
    await assertStatus(deniedOwnerDeletion, 409, "cannot delete an account with owned personal exams");
    assert.equal((await prisma.exam.findUniqueOrThrow({ where: { id: privateExam.id } })).ownerId,
      adminId, "private exam must retain its owner");

    const proExam = await prisma.exam.create({
      data: {
        code: `SEC-PRO-${nonce}`, slug: `smoke-pro-${nonce}`,
        title: "Pro exam", description: "Only VIP may read questions",
        family: "THPTQG", type: "MOCK", accessLevel: "PRO",
        year: 2026, durationMinutes: 30, subjectId, shareMode: "PUBLIC", isPublished: true,
        questions: { create: [{ type: "SINGLE_CHOICE", position: 1, prompt: "Pro question?",
          points: 1, correctText: "PRO-SECRET", explanation: "PRO-SOLUTION",
          answerOptions: { create: [{ label: "A", content: "Yes", isCorrect: true },
            { label: "B", content: "No", isCorrect: false }] } }] },
      },
    });
    createdExamIds.push(proExam.id);
    const anonymousExam = await request(`/api/exams/${proExam.id}`);
    await assertStatus(anonymousExam, 401, "anonymous exam detail must require login");
    const deniedPrivate = await request(`/api/exams/${privateExam.id}`, {}, studentAuth.jar);
    await assertStatus(deniedPrivate, 403, "private exam detail without invitation");
    const deniedPro = await request(`/api/exams/${proExam.id}`, {}, studentAuth.jar);
    await assertStatus(deniedPro, 403, "PRO exam without subscription");
    const catalog = await request("/api/exams", {}, studentAuth.jar);
    await assertStatus(catalog, 200, "exam catalog");
    const listed = await catalog.json() as { exams: Array<Record<string, unknown>> };
    assert.ok(!listed.exams.some((exam) => exam.id === privateExam.id), "private exam must not appear in search");
    assert.ok(listed.exams.some((exam) => exam.id === proExam.id), "public PRO exam can be listed without leaking questions");
    assert.ok(!JSON.stringify(listed).includes(`secret-${nonce}`), "do not leak sharing tokens");
    await prisma.examAccessGrant.create({ data: { examId: privateExam.id, userId: studentId } });
    const grantedPrivate = await request(`/api/exams/${privateExam.id}`, {}, studentAuth.jar);
    await assertStatus(grantedPrivate, 200, "private exam access granted by owner");
    const grantedBody = await grantedPrivate.json() as { exam: Record<string, unknown> };
    assert.ok(!("shareToken" in grantedBody.exam) && !("sharePasswordHash" in grantedBody.exam));
    assert.ok(!JSON.stringify(grantedBody).includes("PRIVATE-ANSWER-SECRET"));
    assert.ok(!JSON.stringify(grantedBody).includes("PRIVATE-SOLUTION-SECRET"));
    assert.ok(!JSON.stringify(grantedBody).includes('"isCorrect"'));
    const ownerPrivate = await request(`/api/exams/${privateExam.id}`, {}, adminAuth.jar);
    await assertStatus(ownerPrivate, 200, "exam owner access");

    console.log("SMOKE: sharing reset revokes userId-only and password-derived grants");
    const resetSharing = await postJson(`/api/exams/${privateExam.id}/sharing`,
      { shareMode: "RESTRICTED", accessEmails: [] }, adminAuth.jar, "PATCH");
    await assertStatus(resetSharing, 200, "owner revokes all sharing grants");
    assert.equal(await prisma.examAccessGrant.count({ where: { examId: privateExam.id } }), 0);
    await assertStatus(await request(`/api/exams/${privateExam.id}`, {}, studentAuth.jar),
      403, "revoked student cannot load private exam");

    const firstPassword = await postJson(`/api/exams/${privateExam.id}/sharing`,
      { shareMode: "PASSWORD", password: "Old-Security-Pass!123" }, adminAuth.jar, "PATCH");
    await assertStatus(firstPassword, 200, "owner enables a password");
    const unlocked = await postJson(`/api/exams/${privateExam.id}/access`,
      { password: "Old-Security-Pass!123" }, studentAuth.jar);
    await assertStatus(unlocked, 200, "student unlocks with current password");

    const started = await postJson("/api/attempts", { examId: privateExam.id }, studentAuth.jar);
    await assertStatus(started, 201, "start privately shared exam");
    const privateAttemptId = (await started.json() as { attemptId: string }).attemptId;
    const concurrentStarts = await Promise.all(Array.from({ length: 4 },
      () => postJson("/api/attempts", { examId: privateExam.id }, studentAuth.jar)));
    for (const response of concurrentStarts) {
      await assertStatus(response, 200, "concurrent start should reuse existing attempt");
      assert.equal((await response.json() as { attemptId: string }).attemptId, privateAttemptId);
    }
    assert.equal(await prisma.attempt.count({
      where: { userId: studentId, examId: privateExam.id, status: "IN_PROGRESS" },
    }), 1, "concurrent tabs must not create duplicate IN_PROGRESS attempts");
    const privateQuestion = await prisma.question.findFirstOrThrow({
      where: { examId: privateExam.id },
      select: { id: true },
    });
    await assertStatus(await postJson(`/api/attempts/${privateAttemptId}/answers`,
      { questionId: privateQuestion.id, value: "A" }, studentAuth.jar, "PATCH"),
      200, "saved answer before deadline");

    const changedPassword = await postJson(`/api/exams/${privateExam.id}/sharing`,
      { shareMode: "PASSWORD", password: "New-Security-Pass!456" }, adminAuth.jar, "PATCH");
    await assertStatus(changedPassword, 200, "owner rotates exam password");
    assert.equal(await prisma.examAccessGrant.count({ where: { examId: privateExam.id } }), 0,
      "password changes must revoke old access grants");
    await assertStatus(await postJson(`/api/exams/${privateExam.id}/access`,
      { password: "Old-Security-Pass!123" }, studentAuth.jar),
      403, "old password must not work");
    await assertStatus(await postJson(`/api/attempts/${privateAttemptId}/answers`,
      { questionId: privateQuestion.id, value: "B" }, studentAuth.jar, "PATCH"),
      403, "revoked student cannot continue an active attempt");

    const invited = await postJson(`/api/exams/${privateExam.id}/sharing`,
      { shareMode: "RESTRICTED", accessEmails: [studentEmail] }, adminAuth.jar, "PATCH");
    await assertStatus(invited, 200, "owner explicitly re-invites a student");
    await assertStatus(await request(`/api/exams/${privateExam.id}`, {}, studentAuth.jar),
      200, "re-invited student regains exam access");

    console.log("SMOKE: server deadline blocks saved answers and helper use");
    await prisma.attempt.update({
      where: { id: privateAttemptId },
      data: { startedAt: new Date(Date.now() - 31 * 60_000) },
    });
    await assertStatus(await postJson(`/api/attempts/${privateAttemptId}/answers`,
      { questionId: privateQuestion.id, value: "A" }, studentAuth.jar, "PATCH"),
      409, "expired attempt cannot save new answers");
    const expiredExamScreen = await request(`/attempts/${privateAttemptId}`, {}, studentAuth.jar);
    await assertStatus(expiredExamScreen, 200, "expired exam shows only submission screen");
    const expiredMarkup = await expiredExamScreen.text();
    assert.ok(expiredMarkup.includes("Đã hết giờ làm bài"));
    assert.ok(!expiredMarkup.includes("Private question?"),
      "server must not send private question bodies when an attempt has expired");

    await assertStatus(await postJson(`/api/attempts/${privateAttemptId}/helpers`,
      { itemId: "fake-helper-id" }, studentAuth.jar),
      409, "expired attempt cannot use a helper");
    const simultaneousSubmissions = await Promise.all(Array.from({ length: 3 },
      () => postJson(`/api/attempts/${privateAttemptId}/submit`, {}, studentAuth.jar)));
    for (const submitted of simultaneousSubmissions) {
      await assertStatus(submitted, 200, "simultaneous submit is idempotent");
    }
    assert.equal(await prisma.walletTransaction.count({
      where: { reference: `attempt-exp-${privateAttemptId}` },
    }), 1, "one attempt must produce exactly one EXP transaction");
    const finalizedAttempt = await prisma.attempt.findUniqueOrThrow({ where: { id: privateAttemptId } });
    assert.equal(finalizedAttempt.status, "SUBMITTED");
    assert.ok(finalizedAttempt.durationSeconds <= 30 * 60,
      "server must cap duration at the authorized exam time");
    await assertStatus(await request(`/api/results/${privateAttemptId}`, {}, studentAuth.jar),
      200, "invited student may review their submitted result");
    const revokedResults = await postJson(`/api/exams/${privateExam.id}/sharing`,
      { shareMode: "RESTRICTED", accessEmails: [] }, adminAuth.jar, "PATCH");
    await assertStatus(revokedResults, 200, "owner revokes completed result access");
    await assertStatus(await request(`/api/results/${privateAttemptId}`, {}, studentAuth.jar),
      403, "previously completed student cannot leak answer keys after revocation");


    console.log("SMOKE: group invite and chat enforce authentication, group membership and moderation");
    const inviteCode = "ABCD2345XY";
    const chatGroup = await prisma.studyGroup.create({ data: {
      name: "Smoke private chat", joinCode: inviteCode, ownerId: adminId!,
      members: { create: { userId: adminId! } },
    } });
    const chatPath = "/api/study-groups/" + chatGroup.id + "/chat";
    try {
      const invitePath = "/nhom-hoc?invite=" + inviteCode;
      const inviteRedirect = await request(invitePath);
      assert.ok([303, 307, 308].includes(inviteRedirect.status), "guest invitation requires login");
      assert.ok(decodeURIComponent(inviteRedirect.headers.get("location") || "").includes(invitePath), "login preserves invitation");
      await assertStatus(await request(chatPath), 401, "anonymous cannot read group chat");
      await assertStatus(await request(chatPath, {}, studentAuth.jar), 404, "nonmember cannot read group chat");
      await assertStatus(await postJson(chatPath, { message: "Blocked" }, studentAuth.jar), 404, "nonmember cannot send group chat");
      await assertStatus(await postJson("/api/study-groups/join", { code: inviteCode }, studentAuth.jar), 200, "join using invitation token");
      const sent = await postJson(chatPath, { message: "Smoke private message" }, studentAuth.jar);
      await assertStatus(sent, 201, "group member sends message");
      const messages = (await sent.json() as { messages: { id: string; text: string }[] }).messages;
      assert.equal(messages.at(-1)?.text, "Smoke private message");
      const messageId = messages.at(-1)!.id;
      await assertStatus(await postJson(chatPath, { message: "Too fast" }, studentAuth.jar), 429, "limit rapid chat sends");
      const history = await request(chatPath, {}, adminAuth.jar);
      await assertStatus(history, 200, "owner reads group chat");
      assert.ok((await history.text()).includes("Smoke private message"));
      const report = await postJson(chatPath + "/report", { messageId, reason: "SPAM" }, adminAuth.jar);
      await assertStatus(report, 200, "member can report group chat");
      const reportId = (await report.json() as { reportId: string }).reportId;
      try {
        await assertStatus(await postJson("/api/admin/requests", { id: reportId, messageId }, studentAuth.jar, "DELETE"), 403, "only admin can moderate reported chat");
        await assertStatus(await postJson("/api/admin/requests", { id: reportId, messageId }, adminAuth.jar, "DELETE"), 200, "admin can remove reported group message");
        assert.equal(await prisma.studyGroupMessage.count({ where: { id: messageId } }), 0);
      } finally { await prisma.leadMessage.deleteMany({ where: { id: reportId } }); }
      await assertStatus(await postJson("/api/study-groups/" + chatGroup.id, {}, studentAuth.jar, "DELETE"), 200, "member leaves group");
      await assertStatus(await request(chatPath, {}, studentAuth.jar), 404, "leaving revokes chat access");
    } finally {
      await prisma.studyGroup.delete({ where: { id: chatGroup.id } });
    }

    console.log("SMOKE: group practice records correctness without grades or EXP");
    const group = await prisma.studyGroup.create({ data: {
      name: "Smoke study group", joinCode: nonce.slice(0, 10), ownerId: adminId!,
      members: { create: [{ userId: adminId! }, { userId: studentId! }] },
      exams: { create: { examId: privateExam.id, sharedById: adminId! } },
    } });
    try {
      const before = await prisma.user.findUniqueOrThrow({ where: { id: studentId } });
      const practice = await postJson("/api/attempts", { examId: privateExam.id, studyGroupId: group.id, mode: "MOCK" }, studentAuth.jar);
      await assertStatus(practice, 201, "group start enforces practice mode");
      const practiceId = (await practice.json() as { attemptId: string }).attemptId;
      const correct = await prisma.answerOption.findFirstOrThrow({ where: { questionId: privateQuestion.id, isCorrect: true } });
      await assertStatus(await postJson(`/api/attempts/${practiceId}/answers`, { questionId: privateQuestion.id, value: correct.id }, studentAuth.jar, "PATCH"), 200, "save group practice answer");
      await assertStatus(await postJson(`/api/attempts/${practiceId}/submit`, {}, studentAuth.jar), 200, "submit group practice");
      const stored = await prisma.attempt.findUniqueOrThrow({ where: { id: practiceId }, include: { answers: true } });
      assert.equal(stored.mode, "PRACTICE");
      assert.equal(stored.studyGroupId, group.id);
      assert.equal(stored.status, "SUBMITTED");
      assert.equal(stored.score, 0);
      assert.equal(stored.maxScore, 0);
      assert.equal(stored.answers[0]?.isCorrect, true);
      assert.equal(await prisma.walletTransaction.count({ where: { reference: `attempt-exp-${practiceId}` } }), 0);
      assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: studentId } })).exp, before.exp);
      await assertStatus(await request(`/nhom-hoc/${group.id}/thong-ke/${privateExam.id}`, {}, adminAuth.jar), 200, "owner views group analytics");
      await assertStatus(await request(`/nhom-hoc/${group.id}/thong-ke/${privateExam.id}`, {}, studentAuth.jar), 404, "member cannot view private group analytics");
      console.log("SMOKE: personal exam analytics is available to the creator only");
      const analyticsPath = `/exams/my/${privateExam.id}/analytics`;
      for (const query of ["", "?source=outside&mode=MOCK", "?source=group&mode=PRACTICE", "?round=2"]) {
        const report = await request(analyticsPath + query, {}, adminAuth.jar);
        await assertStatus(report, 200, "creator can view filtered personal analytics");
        const markup = await report.text();
        assert.ok(markup.includes("Thống kê kết quả đề"));
        if (query !== "?round=2") {
          assert.ok(markup.includes("Phân bố lựa chọn"), "report includes option distribution");
          assert.ok(markup.includes("Đáp án đúng"), "report identifies correct answer");
          assert.ok(markup.includes("Tỷ lệ sai"), "report highlights wrong rate");
          assert.ok(markup.includes("Nội dung câu hỏi"), "report contains question detail");
        }
      }
      await assertStatus(await request(analyticsPath, {}, studentAuth.jar), 404, "a learner cannot view creator analytics");
      console.log("SMOKE: free exam quota is atomic across all modes");
      const counted = await prisma.user.findUniqueOrThrow({ where: { id: studentId } });
      assert.equal(counted.examStartedCount, 2, "resuming concurrent starts must not consume quota");
      await prisma.user.update({ where: { id: studentId }, data: { examStartedCount: 4 } });
      const candidates = ["MOCK", "PRACTICE"] as const;
      const boundary = await Promise.all(candidates.map(mode =>
        postJson("/api/attempts", { examId: privateExam.id, mode }, studentAuth.jar)));
      assert.deepEqual(boundary.map(response => response.status).sort(), [201, 402], "only one concurrent fifth start allowed");
      const winner = boundary.findIndex(response => response.status === 201);
      const winnerBody = await boundary[winner].json() as { attemptId: string };
      const resume = await postJson("/api/attempts", { examId: privateExam.id, mode: candidates[winner] }, studentAuth.jar);
      await assertStatus(resume, 200, "resume fifth attempt without another slot");
      assert.equal((await resume.json() as { attemptId: string }).attemptId, winnerBody.attemptId);
      await assertStatus(await postJson("/api/attempts", { examId: privateExam.id, studyGroupId: group.id }, studentAuth.jar), 402, "group attempts use same quota");
      assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: studentId } })).examStartedCount, 5);

    } finally {
      await prisma.studyGroup.delete({ where: { id: group.id } });
    }

    await assertStatus(await request("/api/exams/create", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://untrusted.example" }, body: "{}" }, studentAuth.jar), 403, "reject cross-origin exam creation");
    console.log("SMOKE: creation route enforces the updated 8-MiB byte bound");
    const hugePayload = await postJson("/api/exams/create", {
      title: "Oversized exam", subjectId, educationLevel: "THCS", durationMinutes: 45,
      questions: [{ prompt: "x".repeat(8 * 1024 * 1024 + 1024), options: ["A", "B"], correctIndex: 0 }],
    }, studentAuth.jar);
    await assertStatus(hugePayload, 413, "large exam request must be blocked");

    console.log("SMOKE: creating more than 100 personal questions preserves answer options");
    const flexibleExamResult = await postJson("/api/exams/create", {
      title: "Long personal practice exam", subjectId, educationLevel: "THPTQG",
      durationMinutes: 35,
      questions: Array.from({ length: 151 }, (_, index) => ({
        prompt: "Câu hỏi luyện tập số " + (index + 1),
        options: ["Phương án A", "Phương án B"],
        correctIndex: 0,
      })),
    }, studentAuth.jar);
    await assertStatus(flexibleExamResult, 201, "personal THPTQG practice may exceed 100 questions");
    const flexibleExamData = await flexibleExamResult.json() as { exam: { id: string } };
    const flexibleExam = await prisma.exam.findUniqueOrThrow({
      where: { id: flexibleExamData.exam.id },
      include: { _count: { select: { questions: true } } },
    });
    assert.equal(flexibleExam._count.questions, 151, "bulk insert must persist every question");
    assert.equal(flexibleExam.durationMinutes, 35, "personal exam time is user-defined");
    assert.equal(flexibleExam.examStructure, null, "personal THPTQG practice must not claim official structure");
    const storedOptions = await prisma.answerOption.count({
      where: { question: { examId: flexibleExam.id } },
    });
    assert.equal(storedOptions, 302, "bulk insert must keep all answer choices");
    await prisma.exam.delete({ where: { id: flexibleExam.id } });

    // Simulate a legacy orphan, previously created by ON DELETE SET NULL.
    // Even when an old record remains published, it must never be visible.
    const orphaned = await prisma.exam.create({
      data: {
        code: `USER-ORPHAN-${nonce}`, slug: `smoke-orphan-${nonce}`,
        title: "Orphaned private user exam", description: "Must never become public",
        family: "THPTQG", type: "PRACTICE", accessLevel: "FREE",
        year: 2026, durationMinutes: 30, subjectId,
        ownerId: null, shareMode: "PUBLIC", isPublished: true,
      },
    });
    createdExamIds.push(orphaned.id);
    await assertStatus(await request(`/api/exams/${orphaned.id}`, {}, studentAuth.jar),
      403, "legacy orphaned personal exam cannot be accessed directly");
    const orphanCatalog = await request("/api/exams", {}, studentAuth.jar);
    await assertStatus(orphanCatalog, 200, "orphaned exam catalog filtering");
    assert.ok(!(await orphanCatalog.text()).includes(orphaned.id),
      "legacy orphaned personal exam must not appear in public catalog");

    const adminRead = await request("/api/admin/payments", {}, adminAuth.jar);
    await assertStatus(adminRead, 200, "admin list payments");
    const body = await adminRead.json() as { items: Array<{ user: Record<string, unknown> }> };
    assert.ok(body.items.some((payment) => payment.user && !("passwordHash" in payment.user)),
      "admin response must never expose user password hashes");

    console.log("SMOKE: only atomic reconciliation may mark payment PAID");
    const createPaid = await postJson("/api/admin/payments", {
      userId: studentId, planId, amount: 75000, status: "PAID",
      provider: "manual-bank-transfer", reference: `BAD-PAID-${nonce}`,
    }, adminAuth.jar);
    await assertStatus(createPaid, 400, "reject direct paid-payment creation");
    const paid = await postJson(`/api/admin/payments/${result.payment?.id}`, { status: "PAID" }, adminAuth.jar, "PUT");
    await assertStatus(paid, 200, "atomic VIP payment settlement");
    const settled = await prisma.payment.findUniqueOrThrow({ where: { id: result.payment!.id } });
    assert.equal(settled.status, "PAID");
    const marker = settled.metadata as Record<string, unknown> | null;
    assert.ok(marker && typeof marker.vipSubscriptionId === "string", "must save linked VIP subscription ID");
    assert.equal(await prisma.subscription.count({ where: { userId: studentId } }), 1,
      "paid payment must activate exactly one VIP subscription");
    const paidAgain = await postJson(`/api/admin/payments/${result.payment?.id}`, { status: "PAID" }, adminAuth.jar, "PUT");
    await assertStatus(paidAgain, 200, "repeat payment confirmation must be idempotent");
    assert.equal(await prisma.subscription.count({ where: { userId: studentId } }), 1,
      "repeated payment confirmation must not extend VIP");
    console.log("SMOKE: standalone Admin also uses atomic VIP confirmation with CSRF protection");
    const adminJar = cookies();
    const adminLogin = await postAdminForm("/login", { email: adminEmail, password }, adminJar);
    await assertStatus(adminLogin, 303, "standalone Admin login");
    assert.ok(adminJar.has("ava_admin_session"), "standalone session cookie was not set");
    const secondCheckout = await postJson("/api/payments/checkout", { planId }, studentAuth.jar);
    await assertStatus(secondCheckout, 201, "second pending VIP checkout");
    const secondData = await secondCheckout.json() as { payment: { id: string } };
    const csrfBlocked = await postAdminForm(
      `/payments/${secondData.payment.id}/status`, { status: "PAID" }, adminJar, false,
    );
    await assertStatus(csrfBlocked, 403, "reject cross-origin/missing-Origin bank approval");
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: secondData.payment.id } })).status, "PENDING");
    const approveSecond = await postAdminForm(
      `/payments/${secondData.payment.id}/status`, { status: "PAID" }, adminJar,
    );
    await assertStatus(approveSecond, 303, "standalone Admin manual bank approval");
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: secondData.payment.id } })).status, "PAID");
    assert.equal(await prisma.subscription.count({ where: { userId: studentId } }), 2);
    const approveSecondAgain = await postAdminForm(
      `/payments/${secondData.payment.id}/status`, { status: "PAID" }, adminJar,
    );
    await assertStatus(approveSecondAgain, 303, "standalone repeated payment verification");
    assert.equal(await prisma.subscription.count({ where: { userId: studentId } }), 2,
      "repeated confirmation on standalone Admin must not create a third subscription");

    const reversal = await postJson(`/api/admin/payments/${result.payment?.id}`, { status: "FAILED" }, adminAuth.jar, "PUT");
    await assertStatus(reversal, 409, "paid payment must not be reverted without reconciliation");
    const unlockedPro = await request(`/api/exams/${proExam.id}`, {}, studentAuth.jar);
    await assertStatus(unlockedPro, 200, "VIP subscription unlocks PRO exam");
    const proBody = await unlockedPro.json();
    assert.ok(!JSON.stringify(proBody).includes("PRO-SECRET"), "never send PRO answer key");
    await assertStatus(await postJson("/api/attempts", { examId: proExam.id }, studentAuth.jar), 201, "VIP bypasses exhausted free attempt quota");
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: studentId } })).examStartedCount, 6);


    const tamper = await postJson(`/api/admin/users/${studentId}`, { coins: 9999999 }, adminAuth.jar, "PUT");
    await assertStatus(tamper, 400, "reject mass assignment of coins");
    const untouched = await prisma.user.findUniqueOrThrow({ where: { id: studentId } });
    assert.equal(untouched.coins, 0);

    const promote = await postJson(`/api/admin/users/${studentId}`, { role: "TEACHER" }, adminAuth.jar, "PUT");
    await assertStatus(promote, 200, "admin explicit teacher promotion");
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: studentId } })).role, "TEACHER");

    console.log("SMOKE: revoked teacher and admin lose Server Component access too");
    const teacherAuth = await login(studentEmail, password);
    assert.equal(teacherAuth.session.user?.role, "TEACHER");
    const activeTeacher = await request("/teacher", {}, teacherAuth.jar);
    await assertStatus(activeTeacher, 200, "teacher dashboard before revocation");
    await prisma.user.update({ where: { id: studentId }, data: { role: "STUDENT" } });
    const staleTeacher = await request("/teacher", {}, teacherAuth.jar);
    assert.ok(staleTeacher.status === 307 || staleTeacher.status === 308,
      "teacher dashboard must redirect after database role revocation");

    console.log("SMOKE: revoked admin role cannot use old authenticated JWT");
    await prisma.user.update({ where: { id: adminId }, data: { role: "STUDENT" } });
    const revoked = await request("/api/admin/users", {}, adminAuth.jar);
    await assertStatus(revoked, 403, "revoke admin while JWT still has ADMIN");
    const revokedAdminPage = await request("/admin", {}, adminAuth.jar);
    assert.ok(revokedAdminPage.status === 307 || revokedAdminPage.status === 308,
      "server-rendered admin page must reject revoked JWT role");
    await prisma.user.update({ where: { id: adminId }, data: { role: "ADMIN" } });

    const privateAsset = await request("/uploads/documents/smoke-secret.pdf", {}, studentAuth.jar);
    await assertStatus(privateAsset, 404, "block direct static document access");

    console.log("SMOKE PASSED: register, credentials login, RBAC, checkout, admin fields, JWT revocation, uploads");
  } finally {
    // Completely disposable test database: cleanup even if an assertion fails.
    if (createdDocumentIds.length) await prisma.document.deleteMany({ where: { id: { in: createdDocumentIds } } });
    for (const name of uploadedFiles) await unlink(documentStoredPath(name)).catch(() => undefined);
    await prisma.leadMessage.deleteMany({ where: { email: contactEmail } });
    if (createdExamIds.length) {
      await prisma.exam.deleteMany({ where: { id: { in: createdExamIds } } });
    }
    if (subjectId) await prisma.subject.delete({ where: { id: subjectId } });
    if (studentId) {
      await prisma.payment.deleteMany({ where: { userId: studentId } });
      await prisma.subscription.deleteMany({ where: { userId: studentId } });
    }
    if (adminId || studentId) {
      await prisma.user.deleteMany({ where: { id: { in: [adminId, studentId].filter((id): id is string => !!id) } } });
    }
    if (planId) await prisma.plan.delete({ where: { id: planId } });
    await prisma.$disconnect();
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
