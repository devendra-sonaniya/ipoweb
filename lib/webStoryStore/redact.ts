/**
 * Log-safe error text for Web Stories (pure; no I/O).
 *
 * Removes connection strings, credentials in URLs, passwords, API keys/secrets, signatures, session tokens,
 * cookies and Authorization headers, plus the exact values of known secret environment variables, then
 * flattens to one line (so the Next.js development log keeps it) and limits the length.
 * Used only for server logs; API responses never include internal error details.
 */
const SECRET_ENV = ["MONGODB_URI", "MONGODB_URL", "ADMIN_SESSION_SECRET", "ADMIN_PASSWORD", "ADMIN_PASSWORD_HASH", "CLOUDINARY_API_SECRET", "CLOUDINARY_API_KEY", "CLOUDINARY_URL", "CRON_SECRET", "GROWW_API_KEY", "GROWW_API_SECRET"];
const MAX = 500;

export function redactSecrets(text: unknown, env: Record<string, string | undefined> = process.env): string {
  let s = typeof text === "string" ? text : String(text ?? "");
  // Exact values of secret environment variables (longest first; ignore trivially short values).
  const values = SECRET_ENV.map((k) => env[k]?.trim()).filter((v): v is string => Boolean(v && v.length >= 6)).sort((a, b) => b.length - a.length);
  for (const v of values) s = s.split(v).join("[redacted]");
  s = s
    .replace(/\bmongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "mongodb://[redacted]")
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@"'<>:]+:[^\s/@"'<>]+@/gi, "$1[redacted]@")
    .replace(/\b(authorization|proxy-authorization)\s*[:=]\s*(?:basic|bearer|token)?\s*[^\s,;"'}]+/gi, "$1: [redacted]")
    .replace(/\b(?:basic|bearer)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "[redacted]")
    .replace(/\b(set-cookie|cookie)\s*[:=]\s*[^\n"'}]+/gi, "$1: [redacted]")
    .replace(/((?:__Host-)?ipoweb_admin)=[^\s;,"'}]+/g, "$1=[redacted]")
    .replace(/(["']?)\b(password|passwd|pwd|secret|api[_-]?secret|api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|token|session|signature|client[_-]?secret)\1(\s*[:=]\s*)(["']?)[^\s,;&"'}]+\4/gi, "$1$2$1$3$4[redacted]$4")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g, "[redacted-token]")
    .replace(/\b[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{32,}\b/g, "[redacted-token]");
  s = s.replace(/\s+/g, " ").trim();
  return s.length > MAX ? `${s.slice(0, MAX)}…` : s;
}

/** "<Name>: <redacted message>" for any thrown value (including non-Error values). */
export function describeError(error: unknown, env?: Record<string, string | undefined>) {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    const extra = typeof code === "string" || typeof code === "number" ? ` (code ${code})` : "";
    return `${error.name}${extra}: ${redactSecrets(error.message, env)}`;
  }
  return `NonError: ${redactSecrets(error, env)}`.trim();
}
