#!/usr/bin/env node
/**
 * Generates ADMIN_PASSWORD_HASH (bcrypt, cost 12) and ADMIN_SESSION_SECRET.
 * Usage: npm run admin:setup
 * The password is read without echo and is never written to disk or logged.
 * Output is printed only to your terminal; this script does not edit any .env file.
 */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import bcrypt from "bcryptjs";

function ask(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (text) => { if (text.startsWith(question)) process.stdout.write(question); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write("\n"); resolve(answer); });
  });
}

const password = await ask("New admin password: ");
const confirm = await ask("Confirm password: ");
const bytes = Buffer.byteLength(password, "utf8");
if (password !== confirm) { console.error("Passwords do not match."); process.exit(1); }
if (password.length < 12) { console.error("Use at least 12 characters."); process.exit(1); }
if (bytes > 72) { console.error("bcrypt uses only the first 72 bytes; use a shorter password (max 72 bytes)."); process.exit(1); }

const hash = await bcrypt.hash(password, 12);
const secret = randomBytes(48).toString("base64url");

console.log(`
# ---- .env.local (Next.js expands "$" in .env files, so each $ is escaped as \\$) ----
ADMIN_PASSWORD_HASH=${hash.replaceAll("$", "\\$")}
ADMIN_SESSION_SECRET=${secret}

# ---- Vercel → Settings → Environment Variables (paste raw values, NO backslashes) ----
ADMIN_PASSWORD_HASH  =  ${hash}
ADMIN_SESSION_SECRET =  ${secret}
`);
