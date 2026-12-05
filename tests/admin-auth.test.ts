import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, ADMIN_SESSION_TTL_SECONDS, createSessionToken, getSessionSecret, readCookie, safeAdminNext, verifySessionToken } from "@/lib/adminSessionToken";

const SECRET = "unit-test-session-secret-0123456789-abcdef";
process.env.ADMIN_SESSION_SECRET = SECRET;

test("session tokens verify only with the right secret, untampered and unexpired", () => {
  const now = Date.UTC(2026, 10, 21, 10);
  const { token, session } = createSessionToken(SECRET, now);
  assert.deepEqual(verifySessionToken(token, SECRET, now), session);
  assert.equal(session.exp - session.iat, ADMIN_SESSION_TTL_SECONDS);
  assert.equal(verifySessionToken(token, "another-secret-another-secret-123456", now), null, "wrong secret");
  const [payload, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...session, exp: session.exp + 999_999 })).toString("base64url");
  assert.equal(verifySessionToken(`${forged}.${sig}`, SECRET, now), null, "tampered payload");
  assert.equal(verifySessionToken(`${payload}.${sig.slice(0, -2)}xx`, SECRET, now), null, "tampered signature");
  assert.equal(verifySessionToken(`${token}.extra`, SECRET, now), null);
  assert.equal(verifySessionToken(token, SECRET, (session.exp + 1) * 1000), null, "expired");
  assert.equal(verifySessionToken(token, SECRET, (session.exp - 1) * 1000)?.sid, session.sid, "valid just before expiry");
  assert.equal(verifySessionToken(token, SECRET, now - 3_600_000), null, "issued in the future");
  assert.equal(verifySessionToken(createSessionToken(SECRET, now, ADMIN_SESSION_TTL_SECONDS * 10).token, SECRET, now), null, "over-long TTL");
  assert.equal(verifySessionToken(token, null, now), null, "no secret configured");
});

test("session secret must be at least 32 characters", () => {
  process.env.ADMIN_SESSION_SECRET = "too-short";
  assert.equal(getSessionSecret(), null);
  process.env.ADMIN_SESSION_SECRET = SECRET;
  assert.equal(getSessionSecret(), SECRET);
});

test("post-login redirect only allows admin paths (no open redirect)", () => {
  assert.equal(safeAdminNext("/admin/market-news?x=1"), "/admin/market-news?x=1");
  assert.equal(safeAdminNext("/admin"), "/admin");
  for (const bad of ["https://evil.com", "//evil.com", "/administrator", "/ipo-gmp", "/admin/login", "", null, undefined]) {
    assert.equal(safeAdminNext(bad), "/admin", String(bad));
  }
  assert.equal(readCookie(`a=1; ${ADMIN_COOKIE_NAME}=abc.def; b=2`), "abc.def");
  assert.equal(readCookie("a=1"), null);
});

test("password verification uses the bcrypt hash and rejects malformed hashes", async () => {
  const { verifyAdminPassword, assertAdminAuthConfigured, AdminAuthConfigError } = await import("@/lib/adminAuth");
  process.env.ADMIN_PASSWORD_HASH = await bcrypt.hash("Correct horse battery 42", 10);
  assert.equal(await verifyAdminPassword("Correct horse battery 42"), true);
  assert.equal(await verifyAdminPassword("correct horse battery 42"), false);
  assert.doesNotThrow(() => assertAdminAuthConfigured());
  process.env.ADMIN_PASSWORD_HASH = "2b12corrupted-by-dollar-expansion";
  assert.throws(() => assertAdminAuthConfigured(), AdminAuthConfigError);
  process.env.ADMIN_PASSWORD_HASH = await bcrypt.hash("weak cost", 4);
  assert.throws(() => assertAdminAuthConfigured(), /cost/);
});

test("proxy redirects admin pages to login, returns 401 for admin APIs, and lets valid sessions through", async () => {
  const { proxy } = await import("@/proxy");
  const req = (path: string, cookie?: string) => new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie: `${ADMIN_COOKIE_NAME}=${cookie}` } : {} });
  const valid = createSessionToken(SECRET).token;
  const expired = createSessionToken(SECRET, Date.now() - (ADMIN_SESSION_TTL_SECONDS + 60) * 1000).token;

  for (const path of ["/admin", "/admin/market-news", "/admin/market-news/edit/abc"]) {
    const res = await proxy(req(path));
    assert.equal(res.status, 307, path);
    assert.equal(res.headers.get("location"), `http://localhost:3000/admin/login?next=${encodeURIComponent(path)}`);
  }
  assert.equal((await proxy(req("/admin", expired))).status, 307, "expired cookie");
  assert.equal((await proxy(req("/admin", "garbage.token"))).status, 307, "forged cookie");
  for (const path of ["/api/admin/market-news", "/api/admin/ai-ipo", "/api/admin/market-news/upload"]) {
    assert.equal((await proxy(req(path))).status, 401, path);
  }
  assert.equal((await proxy(req("/admin/login"))).headers.get("x-middleware-next"), "1", "login page is public");
  assert.equal((await proxy(req("/api/admin/auth/login"))).headers.get("x-middleware-next"), "1", "login API is public");
  assert.equal((await proxy(req("/admin/market-news", valid))).headers.get("x-middleware-next"), "1", "valid session passes");
  assert.equal((await proxy(req("/api/admin/market-news", valid))).headers.get("x-middleware-next"), "1");
  const loggedIn = await proxy(req("/admin/login?next=/admin/market-news", valid));
  assert.equal(loggedIn.headers.get("location"), "http://localhost:3000/admin/market-news", "logged-in user skips login");
});

test("admin APIs reject requests without a session and cross-site writes, before any database access", async () => {
  const { requireAdmin } = await import("@/lib/adminAuth");
  await assert.rejects(requireAdmin(new Request("http://localhost/api/admin/market-news")), (e: { status?: number }) => e.status === 401);
  await assert.rejects(requireAdmin(new Request("http://localhost/api/admin/market-news", { headers: { authorization: "Bearer Devesh4321" } })), (e: { status?: number }) => e.status === 401, "old API key no longer works");
  const valid = createSessionToken(SECRET).token;
  await assert.rejects(requireAdmin(new Request("http://localhost/api/admin/market-news", { method: "POST", headers: { host: "localhost", origin: "https://evil.example", cookie: `${ADMIN_COOKIE_NAME}=${valid}` } })), (e: { status?: number }) => e.status === 403);

  const ipos = await import("@/app/api/ipos/route");
  const write = (method: string) => new Request("http://localhost/api/ipos", { method, headers: { "content-type": "application/json" }, body: "{}" });
  assert.deepEqual(await Promise.all(["POST", "PUT", "PATCH", "DELETE"].map(async (m) => (await (ipos as unknown as Record<string, (r: Request) => Promise<Response>>)[m](write(m))).status)), [401, 401, 401, 401]);
  const extract = await import("@/app/api/ipos/extract/route");
  assert.equal((await extract.POST(write("POST"))).status, 401);
});

test("login returns 503 without leaking details when auth is not configured", async () => {
  const saved = process.env.ADMIN_PASSWORD_HASH;
  delete process.env.ADMIN_PASSWORD_HASH;
  const { POST } = await import("@/app/api/admin/auth/login/route");
  const res = await POST(new Request("http://localhost/api/admin/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "x" }) }));
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { message: "Admin login is not configured on the server." });
  process.env.ADMIN_PASSWORD_HASH = saved;
});
