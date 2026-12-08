import test from "node:test";
import assert from "node:assert/strict";
import { canManageClassroom, classroomScoreStart, validClassroomInvite } from "../src/lib/classroom-policy";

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
