import test from "node:test";
import assert from "node:assert/strict";
import { canManageClassroom, classroomScoreStart, validClassroomInvite, classroomStudentLimit, canApproveClassroomStudent } from "../src/lib/classroom-policy";

test("class management requires both ownership and teacher mode", () => {
 assert.equal(canManageClassroom({ id: "t", role: "TEACHER" }, "t"), true);
 assert.equal(canManageClassroom({ id: "t", role: "STUDENT" }, "t"), false);
 assert.equal(canManageClassroom({ id: "other", role: "TEACHER" }, "t"), false);
 assert.equal(canManageClassroom({ id: "other", role: "ADMIN" }, "t"), false);
});
test("score window never includes pre-approval or pre-assignment attempts", () => {
 const early = new Date("2026-12-01"), late = new Date("2026-12-09");
 assert.equal(classroomScoreStart(early, late).getTime(), late.getTime());
 assert.equal(classroomScoreStart(late, early).getTime(), late.getTime());
});
test("invite code must be a 192-bit hex token", () => {
 assert.equal(validClassroomInvite("a".repeat(48)), true);
 assert.equal(validClassroomInvite("abc"), false);
 assert.equal(validClassroomInvite("z".repeat(48)), false);
});

test("free classrooms permit exactly five approved students", () => {
  assert.equal(classroomStudentLimit(false), 5);
  assert.equal(canApproveClassroomStudent(4, false), true);
  assert.equal(canApproveClassroomStudent(5, false), false);
  assert.equal(canApproveClassroomStudent(12, false), false);
  assert.equal(canApproveClassroomStudent(4, false), true);
});
test("VIP extends classroom capacity up to the existing technical cap", () => {
  assert.equal(classroomStudentLimit(true), 500);
  assert.equal(canApproveClassroomStudent(5, true), true);
  assert.equal(canApproveClassroomStudent(499, true), true);
  assert.equal(canApproveClassroomStudent(500, true), false);
  assert.equal(canApproveClassroomStudent(8, false), false);
});
