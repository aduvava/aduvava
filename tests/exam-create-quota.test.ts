import test from "node:test";
import assert from "node:assert/strict";
import { canCreatePersonalExam, freeStudentExamRemaining } from "../src/lib/exam-create-quota";

test("student free quota allows two creations and then requires active VIP", () => {
  assert.equal(canCreatePersonalExam("STUDENT", 0, false), true);
  assert.equal(canCreatePersonalExam("STUDENT", 1, false), true);
  assert.equal(canCreatePersonalExam("STUDENT", 2, false), false);
  assert.equal(canCreatePersonalExam("STUDENT", 100, false), false);
  assert.equal(canCreatePersonalExam("STUDENT", 2, true), true);
});
test("free slots never go below zero; teacher and admin modes unchanged", () => {
  assert.equal(freeStudentExamRemaining(0), 2);
  assert.equal(freeStudentExamRemaining(1), 1);
  assert.equal(freeStudentExamRemaining(2), 0);
  assert.equal(freeStudentExamRemaining(100), 0);
  assert.equal(canCreatePersonalExam("TEACHER", 100, false), true);
  assert.equal(canCreatePersonalExam("ADMIN", 100, false), true);
});
