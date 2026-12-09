import { test } from "node:test";
import assert from "node:assert/strict";
import { canStartExam, freeExamAttemptsRemaining } from "../src/lib/exam-attempt-quota";

test("five starts per account, shared by all modes; VIP and admin exempt", () => {
  for (const role of ["STUDENT", "TEACHER"]) {
    for (let count = 0; count < 5; count++) assert.equal(canStartExam(role, count, false), true);
    assert.equal(canStartExam(role, 5, false), false);
    assert.equal(canStartExam(role, 100, true), true);
    assert.equal(canStartExam(role, 100, false), false);
  }
  assert.equal(canStartExam("ADMIN", 100, false), true);
  assert.equal(freeExamAttemptsRemaining(4), 1);
  assert.equal(freeExamAttemptsRemaining(100), 0);
});
