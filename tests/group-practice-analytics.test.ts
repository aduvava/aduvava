import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPracticeAnalytics, hasPracticeAnswer } from "../src/lib/group-practice-analytics";

test("separates rounds, blanks, wrong answers and pending essays", () => {
  const q = [{ id: "q", position: 1, type: "SINGLE_CHOICE", answerOptions: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }];
  const attempts = [
    { id: "1", userId: "u1", answers: [{ questionId: "q", value: "b", isCorrect: false }] },
    { id: "2", userId: "u2", answers: [{ questionId: "q", value: null, isCorrect: false }] },
    { id: "3", userId: "u1", answers: [{ questionId: "q", value: "a", isCorrect: true }] },
    { id: "4", userId: "u3", answers: [{ questionId: "q", value: "essay", isCorrect: null }] },
  ];
  const first = buildPracticeAnalytics(q, attempts, 1);
  assert.equal(first.totalAttempts, 4);
  assert.equal(first.participants, 3);
  assert.equal(first.rounds, 2);
  assert.equal(first.rows[0].wrong, 1);
  assert.equal(first.rows[0].skipped, 1);
  assert.equal(first.rows[0].pending, 1);
  assert.equal(first.rows[0].wrongRate, 1);
  const second = buildPracticeAnalytics(q, attempts, 2);
  assert.equal(second.selectedCount, 1);
  assert.equal(second.rows[0].correct, 1);
  assert.equal(second.rows[0].wrongRate, 0);
  assert.equal(hasPracticeAnswer({ x: false }), true);
  assert.equal(hasPracticeAnswer({}), false);
});
test("empty analytics does not manufacture percentages", () => {
  const r = buildPracticeAnalytics([{ id: "q", position: 1, type: "ESSAY", answerOptions: [] }], [], 1);
  assert.equal(r.rounds, 0);
  assert.equal(r.rows[0].wrongRate, null);
});
