"use client";

import { useLinkStatus } from "next/link";

export function NavigationPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span role="status" aria-label="Đang tải trang" className="pointer-events-none inline-flex shrink-0 items-center justify-center align-middle">
      <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" />
    </span>
  );
}
