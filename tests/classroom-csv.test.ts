import test from "node:test";
import assert from "node:assert/strict";
import { classroomCsv, classroomCsvCell } from "../src/lib/classroom-csv";

test("classroom CSV quotes and neutralizes formula injection", () => {
  assert.equal(classroomCsvCell('A,"B"'), '"A,""B"""');
  assert.equal(classroomCsvCell("  =1+1"), '"\'  =1+1"');
  assert.equal(classroomCsvCell("@SUM(A1)"), '"\'@SUM(A1)"');
  assert.equal(classroomCsvCell(-2), '"-2"');
});
test("classroom CSV includes BOM and preserves Vietnamese", () => {
  assert.equal(classroomCsv([["Tên", "Điểm"], ["Học sinh", 9]]), '\uFEFF"Tên","Điểm"\r\n"Học sinh","9"\r\n');
});
