"use client";

/** Same-origin fetch for admin APIs; the HttpOnly session cookie is sent automatically. */
export async function adminFetch(input: string, init?: RequestInit) {
  const response = await fetch(input, { ...init, credentials: "same-origin" });
  if (response.status === 401 && typeof window !== "undefined") {
    const next = window.location.pathname + window.location.search;
    window.location.assign(`/admin/login?next=${encodeURIComponent(next)}&expired=1`);
  }
  return response;
}

export async function adminLogout() {
  await fetch("/api/admin/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
  window.location.assign("/admin/login");
}
