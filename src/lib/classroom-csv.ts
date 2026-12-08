// RFC 4180, UTF-8 BOM for Excel; prevent formula injection in user input.
export function classroomCsvCell(value: string | number | null) {
  const raw = value == null ? "" : String(value);
  const text = typeof value === "string" && /^[\s\u0000-\u001f]*[=+@-]/u.test(raw) ? "'" + raw : raw;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function classroomCsv(rows: (string | number | null)[][]) {
  return "\uFEFF" + rows.map(row => row.map(classroomCsvCell).join(",")).join("\r\n") + "\r\n";
}
