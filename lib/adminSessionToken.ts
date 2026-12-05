import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Stateless, HMAC-SHA256 signed admin session token: base64url(payload).base64url(sig).
 * Signature + expiry are checked here (cheap enough for proxy.ts); server-side
 * revocation (logout) is checked by lib/adminAuth.ts on every admin API call.
 */
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;
export const ADMIN_COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-ipoweb_admin" : "ipoweb_admin";
const MIN_SECRET_LENGTH = 32;

export type AdminSession = { sid: string; iat: number; exp: number };

export function getSessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function createSessionToken(secret: string, now = Date.now(), ttlSeconds = ADMIN_SESSION_TTL_SECONDS) {
  const iat = Math.floor(now / 1000);
  const session: AdminSession = { sid: randomBytes(18).toString("base64url"), iat, exp: iat + ttlSeconds };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return { token: `${payload}.${sign(payload, secret)}`, session };
}

export function verifySessionToken(token: string | undefined | null, secret: string | null, now = Date.now()): AdminSession | null {
  if (!token || !secret || token.length > 512) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, secret));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AdminSession;
    const seconds = Math.floor(now / 1000);
    if (typeof session.sid !== "string" || !Number.isInteger(session.iat) || !Number.isInteger(session.exp)) return null;
    if (session.exp <= seconds || session.iat > seconds + 60 || session.exp - session.iat > ADMIN_SESSION_TTL_SECONDS) return null;
    return session;
  } catch {
    return null;
  }
}

export function readCookie(cookieHeader: string | null, name = ADMIN_COOKIE_NAME) {
  for (const part of cookieHeader?.split(";") ?? []) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

/** Only same-site admin paths are allowed as post-login destinations. */
export function safeAdminNext(value: string | null | undefined) {
  return value && /^\/admin(?:[/?#]|$)/.test(value) && !value.startsWith("//") && !value.startsWith("/admin/login") ? value : "/admin";
}
