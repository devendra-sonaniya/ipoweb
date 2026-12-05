import { NextResponse } from "next/server";
import { AdminAuthConfigError, assertAdminAuthConfigured, clearLoginFailures, clientKey, loginBlockedFor, recordLoginFailure, sessionCookieOptions, verifyAdminPassword } from "@/lib/adminAuth";
import { ADMIN_COOKIE_NAME, createSessionToken, getSessionSecret } from "@/lib/adminSessionToken";
import { boundedJSON, EngineError } from "@/lib/ipoEngineSecurity";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };
const fail = (message: string, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json({ message }, { status, headers: { ...noStore, ...headers } });

/** Password-only admin login. The password and hash never leave the server. */
export async function POST(request: Request) {
  try {
    assertAdminAuthConfigured();
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) return fail("Cross-site login is not allowed.", 403);

    const key = clientKey(request);
    const wait = await loginBlockedFor(key);
    if (wait) return fail(`Too many login attempts. Try again in ${Math.ceil(wait / 60)} minute(s).`, 429, { "Retry-After": String(wait) });

    const body = await boundedJSON(request, 2_000);
    const password = typeof body.password === "string" ? body.password : "";
    if (!password || password.length > 256 || !(await verifyAdminPassword(password))) {
      await recordLoginFailure(key);
      console.warn("[admin-auth] failed login", { client: key.slice(0, 11), at: new Date().toISOString() });
      return fail("Incorrect password.", 401);
    }

    await clearLoginFailures(key);
    const { token, session } = createSessionToken(getSessionSecret()!);
    const response = NextResponse.json({ ok: true, expiresAt: new Date(session.exp * 1000).toISOString() }, { headers: noStore });
    response.cookies.set(ADMIN_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    if (error instanceof AdminAuthConfigError) {
      console.error("[admin-auth] configuration error:", error.message);
      return fail("Admin login is not configured on the server.", 503);
    }
    if (error instanceof EngineError) return fail(error.message, error.status);
    console.error("[admin-auth] login error", { errorType: error instanceof Error ? error.name : "Unknown" });
    return fail("Login is temporarily unavailable. Try again shortly.", 503);
  }
}
