import { NextResponse } from "next/server";
import { revokeAdminSession, sessionCookieOptions, sessionFromRequest } from "@/lib/adminAuth";
import { ADMIN_COOKIE_NAME } from "@/lib/adminSessionToken";

export const runtime = "nodejs";

/** Revokes the session server-side (so a copied cookie stops working) and clears the cookie. */
export async function POST(request: Request) {
  const session = sessionFromRequest(request);
  if (session) await revokeAdminSession(session).catch(() => console.error("[admin-auth] logout revocation failed"));
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ADMIN_COOKIE_NAME, "", sessionCookieOptions(0));
  return response;
}
