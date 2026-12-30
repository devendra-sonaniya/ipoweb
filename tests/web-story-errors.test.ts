import { test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";

/*
 * Fix 1 (safe error logging) and Fix 2 (best-effort audit logging). In-memory only: no database, no Cloudinary.
 * All "secrets" below are fake test values.
 */
process.env.ADMIN_SESSION_SECRET ??= "web-story-errors-test-secret-0123456789abcdef";

import { describeError, redactSecrets } from "@/lib/webStoryStore/redact";
import { recordAudit, type AuditEntry } from "@/lib/webStoryStore/audit";

/** Captures console.error lines while `fn` runs. */
async function captureErrors(fn: () => Promise<unknown> | unknown) {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => { lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")); };
  try { await fn(); } finally { console.error = original; }
  return lines;
}

const FAKE_ENV = { MONGODB_URI: "mongodb+srv://ipoweb_user:Sup3rS3cretPw@cluster0.abcde.mongodb.net/ipoweb?retryWrites=true", CLOUDINARY_API_SECRET: "cldSecretValue_9876543210", CLOUDINARY_API_KEY: "123456789012345", ADMIN_SESSION_SECRET: "adminSessionSecretValue_0123456789" };

test("redaction: connection strings, URL credentials, passwords, keys, tokens, cookies and env secret values", () => {
  const raw = [
    "MongoServerSelectionError: connect failed mongodb+srv://ipoweb_user:Sup3rS3cretPw@cluster0.abcde.mongodb.net/ipoweb",
    "mongodb://admin:hunter2@10.0.0.1:27017/db",
    "fetch https://key123:shh@api.cloudinary.com/v1_1/x",
    "Authorization: Basic MTIzNDU2Nzg5MDEyMzQ1OmNsZFNlY3JldFZhbHVl",
    "header bearer abcdefghijklmnopqrstuvwxyz0123",
    "cookie: ipoweb_admin=eyJzaWQiOiJhYmMifQ.c2lnbmF0dXJlLXZhbHVlLWhlcmUtMTIzNDU2Nzg5MDEy; other=1",
    "Set-Cookie: __Host-ipoweb_admin=tokenvalue123; Path=/",
    "password=hunter2&api_key=AKIA1234567 secret: \"shhh-value\" token=tok_abc signature=deadbeef",
    '{"api_secret":"cldSecretValue_9876543210","apiKey":"123456789012345"}',
    "session ipoweb_admin=abc.def",
    "plain adminSessionSecretValue_0123456789 leaked",
  ].join("\n");
  const out = redactSecrets(raw, FAKE_ENV);
  for (const secret of ["Sup3rS3cretPw", "ipoweb_user", "hunter2", "key123:shh", "MTIzNDU2Nzg5MDEyMzQ1", "abcdefghijklmnopqrstuvwxyz0123", "eyJzaWQiOiJhYmMifQ", "tokenvalue123", "AKIA1234567", "shhh-value", "tok_abc", "deadbeef", "cldSecretValue_9876543210", "123456789012345", "adminSessionSecretValue_0123456789", "10.0.0.1:27017"]) {
    assert.ok(!out.includes(secret), `leaked: ${secret}\n${out}`);
  }
  assert.ok(!out.includes("\n"), "one line (kept by the development log)");
  assert.match(out, /MongoServerSelectionError: connect failed mongodb:\/\/\[redacted\]/, "useful context is kept");
  assert.ok(redactSecrets("x".repeat(2000)).length <= 501, "length limited");
  assert.equal(redactSecrets("Image is too large (maximum 5 MB)."), "Image is too large (maximum 5 MB).", "ordinary messages unchanged");
});

test("describeError: name, code and redacted message for any thrown value", () => {
  const e = Object.assign(new Error("auth failed for mongodb+srv://u:p@h/db"), { name: "MongoServerError", code: 18 });
  assert.equal(describeError(e), "MongoServerError (code 18): auth failed for mongodb://[redacted]");
  assert.equal(describeError(new TypeError("x is not a function")), "TypeError: x is not a function");
  assert.equal(describeError("password=abc123"), "NonError: password=[redacted]");
  assert.equal(describeError(undefined), "NonError:");
});

test("Fix 1: unknown errors are logged with name + sanitized message; the API response stays generic", async () => {
  const { storyFailure } = await import("@/lib/webStoryStore/api");
  const { StoryError } = await import("@/lib/webStoryStore/logic");
  const { ImageStorageError } = await import("@/lib/marketNews/cloudinary");
  let res: Response | undefined;
  const lines = await captureErrors(() => { res = storyFailure(Object.assign(new Error("connection to mongodb+srv://ipoweb_user:Sup3rS3cretPw@cluster0.x.mongodb.net failed"), { name: "MongoNetworkError" }), "upload"); });
  assert.equal(res!.status, 500);
  assert.deepEqual(await res!.json(), { message: "Web Stories service is temporarily unavailable." }, "no internal details in the response");
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^\[web-stories\] operation=upload error=MongoNetworkError: connection to mongodb:\/\/\[redacted\] failed$/);
  assert.ok(!lines[0].includes("Sup3rS3cretPw") && !lines[0].includes("ipoweb_user"));

  // Known errors: unchanged responses, nothing logged.
  const known = await captureErrors(async () => {
    const a = storyFailure(new StoryError("Choose a category.", 422), "create");
    assert.deepEqual([a.status, (await a.json()).message], [422, "Choose a category."]);
    const b = storyFailure(new ImageStorageError("Image is too large.", 422), "upload");
    assert.deepEqual([b.status, (await b.json()).message], [422, "Image is too large."]);
  });
  assert.deepEqual(known, []);
});

test("Fix 2: audit failures (connection or insert) never fail the action and are logged separately, sanitized", async () => {
  const entry = { storyId: new ObjectId("6b354f0c0a5ac6380b25acca"), action: "image_uploaded" as const, sessionRef: "session:0123456789abcdef", details: { publicId: "ipoweb/web-stories/manual/abc" } };

  // Database connection fails while getting the audit collection.
  const connectFail = await captureErrors(() => recordAudit(async () => { throw Object.assign(new Error("Server selection timed out for mongodb+srv://u:Sup3rS3cretPw@c.mongodb.net"), { name: "MongoServerSelectionError" }); }, entry));
  assert.equal(connectFail.length, 1);
  assert.match(connectFail[0], /^\[web-stories\] Audit log write failed: action=image_uploaded story=6b354f0c0a5ac6380b25acca error=MongoServerSelectionError: Server selection timed out for mongodb:\/\/\[redacted\]$/);
  assert.ok(!connectFail[0].includes("Sup3rS3cretPw"));

  // Insert fails.
  const insertFail = await captureErrors(() => recordAudit({ insertOne: async () => { throw Object.assign(new Error("not authorized on ipoweb to execute command { insert: \"web_story_audit\" }"), { name: "MongoServerError", code: 13 }); } }, entry));
  assert.match(insertFail[0], /Audit log write failed: action=image_uploaded .* error=MongoServerError \(code 13\): not authorized/);

  // Synchronous throw from the sink factory.
  const syncFail = await captureErrors(() => recordAudit(() => { throw new TypeError("collection is not a function"); }, entry));
  assert.match(syncFail[0], /error=TypeError: collection is not a function/);

  // Working audit: entry stored exactly as before, nothing logged.
  const stored: AuditEntry[] = [];
  const ok = await captureErrors(() => recordAudit(async () => ({ insertOne: async (e: AuditEntry) => { stored.push(e); } }), entry));
  assert.deepEqual(ok, []);
  assert.equal(stored.length, 1);
  assert.deepEqual([stored[0].action, String(stored[0].storyId), stored[0].sessionRef, stored[0].at instanceof Date], ["image_uploaded", "6b354f0c0a5ac6380b25acca", "session:0123456789abcdef", true]);
  assert.equal(await recordAudit(null, entry), undefined, "no sink: nothing to do");
});

test("Fix 2 in the store: a failing audit log does not fail upload logging, create, save or publish-related actions", async () => {
  const repo = await import("@/lib/webStoryStore/repository");
  const failing = { insertOne: async () => { throw new Error("audit down"); } };
  const lines = await captureErrors(async () => {
    await repo.logImageUpload("6b354f0c0a5ac6380b25acca", "ipoweb/web-stories/manual/abc", { audit: failing, actor: "session:x" });
  });
  assert.equal(lines.length, 1, "upload verification result is not affected; the audit failure is logged once");
  assert.match(lines[0], /Audit log write failed: action=image_uploaded/);

  // Full draft actions with an in-memory story collection and a failing audit sink.
  const docs: Record<string, unknown>[] = [];
  const col = {
    createIndex: async () => { throw new Error("no index creation in tests"); },
    insertOne: async (d: Record<string, unknown>) => { const _id = new ObjectId(); docs.push({ ...d, _id }); return { insertedId: _id }; },
    findOne: async (f: Record<string, unknown>) => docs.find((d) => String(d._id) === String(f._id)) ?? null,
    find: () => ({ toArray: async () => docs, sort() { return this; }, limit() { return this; } }),
    updateOne: async (f: Record<string, unknown>, u: { $set: Record<string, unknown> }) => { const d = docs.find((x) => String(x._id) === String(f._id)); if (d) Object.assign(d, u.$set); return { matchedCount: d ? 1 : 0 }; },
    deleteOne: async () => ({ deletedCount: 0 }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const deps = { col: col as any, audit: failing, actor: "session:x" };
  const logged = await captureErrors(async () => {
    const id = await repo.createContentStory("MANUAL_IMAGE", { title: "IPO allotment explained", category: "IPO Explainer" }, deps);
    await repo.saveStoryDraft(id, { content: { title: "IPO allotment explained", category: "IPO Explainer", description: null, destinationUrl: null, destinationLabel: null, coverIndex: 0, seoTitle: null, seoDescription: null, slides: [] } }, deps);
    assert.equal(docs.length, 1, "story created and saved despite audit failures");
  });
  assert.deepEqual(logged.map((l) => /action=(\w+)/.exec(l)?.[1]), ["created", "edited"], "each audit failure is reported");
});
