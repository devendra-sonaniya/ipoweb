/**
 * Web Story audit log (MongoDB collection "web_story_audit").
 *
 * IPOWEB has a single shared admin password, so there is no individual administrator identity. Each entry
 * records a session reference: a one-way hash of the random admin session id. It tells whether two actions
 * came from the same login session; it does NOT identify a person. The session token, cookie, password and
 * connection details are never stored or logged.
 */
import { createHash } from "node:crypto";
import type { ObjectId } from "mongodb";
import { describeError } from "./redact";

export const AUDIT_ACTIONS = ["created", "edited", "published", "publish_blocked", "unpublished", "deleted", "duplicated", "image_uploaded", "image_replaced", "image_removed"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type AuditEntry = { storyId: ObjectId | null; action: AuditAction; sessionRef: string | null; at: Date; details?: Record<string, string | number | boolean | string[] | null> };

/** "session:<16 hex>": stable for one login session, not reversible to the session id or token. */
export function sessionRef(session: { sid: string } | null | undefined) {
  if (!session || typeof session.sid !== "string" || !session.sid) return null;
  return `session:${createHash("sha256").update(`ipoweb-web-story-audit:${session.sid}`).digest("hex").slice(0, 16)}`;
}

export type AuditSink = { insertOne(doc: AuditEntry): Promise<unknown> };
/**
 * Appends an audit entry, best-effort: getting the audit collection (database connection) and the insert are
 * both inside the try, so an audit failure never fails or undoes the action itself. The failure is not
 * swallowed: it is logged separately as one sanitized line (no secrets, no session id).
 * `sink` may be the sink or a function that returns it (so connection errors are covered too).
 */
export async function recordAudit(sink: AuditSink | null | (() => AuditSink | null | Promise<AuditSink | null>), entry: Omit<AuditEntry, "at"> & { at?: Date }) {
  try {
    const target = typeof sink === "function" ? await sink() : sink;
    if (!target) return;
    await target.insertOne({ ...entry, at: entry.at ?? new Date() });
  } catch (error) {
    console.error(`[web-stories] Audit log write failed: action=${entry.action} story=${entry.storyId ? String(entry.storyId) : "-"} error=${describeError(error)}`);
  }
}

/** Image changes between two working copies (by Cloudinary public id), for image_replaced / image_removed entries. */
export function imageChanges(before: string[], after: string[]) {
  const a = new Set(after), b = new Set(before);
  const removed = before.filter((id) => !a.has(id)), added = after.filter((id) => !b.has(id));
  return { removed, added, replaced: Math.min(removed.length, added.length) };
}
