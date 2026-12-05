import { NextRequest, NextResponse } from "next/server";
import { getCanonicalSlugForOldSlug } from "@/lib/ipoRepository";
import { ADMIN_COOKIE_NAME, getSessionSecret, safeAdminNext, verifySessionToken } from "@/lib/adminSessionToken";

const PUBLIC_ADMIN_PATHS = new Set(["/admin/login", "/api/admin/auth/login", "/api/admin/auth/logout"]);

/**
 * Admin gate: unauthenticated /admin pages redirect to /admin/login and /api/admin/*
 * returns 401. Every admin API additionally re-checks the session (incl. logout
 * revocation) on the server, so this is a first line of defence, not the only one.
 */
function adminGate(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = verifySessionToken(request.cookies.get(ADMIN_COOKIE_NAME)?.value, getSessionSecret());

  if (PUBLIC_ADMIN_PATHS.has(pathname)) {
    if (pathname === "/admin/login" && session) {
      return NextResponse.redirect(new URL(safeAdminNext(request.nextUrl.searchParams.get("next")), request.url));
    }
    return NextResponse.next({ headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  if (session) return NextResponse.next({ headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ message: "Admin login required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const login = new URL("/admin/login", request.url);
  login.searchParams.set("next", safeAdminNext(pathname + search));
  return NextResponse.redirect(login);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/")) return adminGate(request);

  const oldSlug = pathname.slice("/ipo/".length);
  const canonicalSlug = await getCanonicalSlugForOldSlug(oldSlug);

  if (!canonicalSlug) return NextResponse.next();

  return NextResponse.redirect(
    new URL(`/ipo/${canonicalSlug}`, request.url),
    301
  );
}

export const config = {
  matcher: ["/ipo/:slug", "/admin", "/admin/:path*", "/api/admin/:path*"],
};
