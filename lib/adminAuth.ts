import "server-only";

import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { EngineError } from "@/lib/ipoEngineSecurity";
import { connectToDatabase } from "@/lib/mongodb";
import { ADMIN_COOKIE_NAME, ADMIN_SESSION_TTL_SECONDS, getSessionSecret, readCookie, verifySessionToken, type AdminSession } from "@/lib/adminSessionToken";

/* ---------------- Password ---------------- */

const BCRYPT_HASH = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/;
export const LOGIN_LIMITS = { perIp: 5, global: 100, windowMs: 15 * 60_000 } as const;

export class AdminAuthConfigError extends Error {}

function getPasswordHash() {
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const cost = Number(hash?.match(BCRYPT_HASH)?.[1]);
  if (!hash || !cost) {
    // Never log the value. A common cause is unescaped "$" in .env files (use "\$").
    throw new AdminAuthConfigError("ADMIN_PASSWORD_HASH is missing or not a valid bcrypt hash (escape each $ as \\$ in .env files).");
  }
  if (cost < 10) throw new AdminAuthConfigError("ADMIN_PASSWORD_HASH bcrypt cost must be at least 10.");
  return hash;
}

export function assertAdminAuthConfigured() {
  getPasswordHash();
  if (!getSessionSecret()) throw new AdminAuthConfigError("ADMIN_SESSION_SECRET is missing or shorter than 32 characters.");
}

export async function verifyAdminPassword(password: string) {
  return bcrypt.compare(password, getPasswordHash());
}

/* ---------------- Rate limiting (MongoDB, shared across serverless instances) ---------------- */

type AttemptDoc = { _id: string; count: number; expiresAt: Date };
declare global {
  var __adminAuthIndexes: Promise<void> | undefined;
}

async function authCollections() {
  const db = await connectToDatabase();
  const attempts = db.collection<AttemptDoc>("admin_login_attempts");
  const revoked = db.collection<{ _id: string; expiresAt: Date }>("admin_session_revocations");
  globalThis.__adminAuthIndexes ??= Promise.all([
    attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "admin_attempts_ttl" }),
    revoked.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "admin_revocations_ttl" }),
  ]).then(() => undefined).catch((error) => { globalThis.__adminAuthIndexes = undefined; throw error; });
  await globalThis.__adminAuthIndexes;
  return { attempts, revoked };
}

export function clientKey(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  return `ip:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
}

/** Returns seconds to wait when blocked, otherwise 0. */
export async function loginBlockedFor(key: string, now = new Date()) {
  const { attempts } = await authCollections();
  const docs = await attempts.find({ _id: { $in: [key, "global"] }, expiresAt: { $gt: now } }).toArray();
  const blocked = docs.filter((d) => d.count >= (d._id === "global" ? LOGIN_LIMITS.global : LOGIN_LIMITS.perIp));
  if (!blocked.length) return 0;
  return Math.max(1, Math.ceil((Math.max(...blocked.map((d) => d.expiresAt.getTime())) - now.getTime()) / 1000));
}

export async function recordLoginFailure(key: string, now = new Date()) {
  const { attempts } = await authCollections();
  for (const id of [key, "global"]) {
    const live = await attempts.updateOne({ _id: id, expiresAt: { $gt: now } }, { $inc: { count: 1 } });
    if (!live.matchedCount) {
      await attempts.updateOne({ _id: id }, { $set: { count: 1, expiresAt: new Date(now.getTime() + LOGIN_LIMITS.windowMs) } }, { upsert: true });
    }
  }
}

export async function clearLoginFailures(key: string) {
  const { attempts } = await authCollections();
  await attempts.deleteOne({ _id: key });
}

/* ---------------- Sessions ---------------- */

export function sessionCookieOptions(maxAge = ADMIN_SESSION_TTL_SECONDS) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge };
}

export async function revokeAdminSession(session: AdminSession) {
  const { revoked } = await authCollections();
  await revoked.updateOne({ _id: session.sid }, { $set: { expiresAt: new Date(session.exp * 1000) } }, { upsert: true });
}

export function sessionFromRequest(request: Request) {
  return verifySessionToken(readCookie(request.headers.get("cookie")), getSessionSecret());
}

/** Blocks cross-site state-changing requests even if a browser sends the cookie. */
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Server-side guard for every admin API. Throws EngineError(401/403). */
export async function requireAdmin(request: Request): Promise<AdminSession> {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !sameOrigin(request)) {
    throw new EngineError("Cross-site admin requests are not allowed.", 403);
  }
  const session = sessionFromRequest(request);
  if (!session) throw new EngineError("Admin login required.", 401);
  const { revoked } = await authCollections();
  if (await revoked.findOne({ _id: session.sid }, { projection: { _id: 1 } })) throw new EngineError("Admin session has ended. Log in again.", 401);
  return session;
}

/** For routes that return early: null when authorized, otherwise a 401/403/503 JSON response. */
export async function adminAuthFailure(request: Request): Promise<Response | null> {
  try {
    await requireAdmin(request);
    return null;
  } catch (error) {
    const status = error instanceof EngineError ? error.status : 503;
    const message = error instanceof EngineError ? error.message : "Admin authentication is temporarily unavailable.";
    return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}

export { ADMIN_COOKIE_NAME };
