/** Google profile photos must use the existing CSP-approved host family. */
export function googleAvatarUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      url.hostname.endsWith(".googleusercontent.com") ? url.href : null;
  } catch { return null; }
}

export function resolveAccountAvatar(stored: string | null | undefined, session: string | null | undefined) {
  return stored?.trim() || googleAvatarUrl(session);
}
