const codePattern = /^[A-HJ-NP-Z2-9]{10}$/;

export function groupInvitePath(code: string) {
  return "/nhom-hoc?invite=" + encodeURIComponent(code);
}

export function parseGroupInvite(value: string, origin: string): string | null {
  const input = value.trim();
  if (codePattern.test(input.toUpperCase())) return input.toUpperCase();
  try {
    const url = new URL(input);
    if (url.origin !== origin || url.pathname !== "/nhom-hoc" || url.username || url.password) return null;
    const codes = url.searchParams.getAll("invite");
    const code = codes.length === 1 ? codes[0].toUpperCase() : "";
    return codePattern.test(code) ? code : null;
  } catch { return null; }
}
