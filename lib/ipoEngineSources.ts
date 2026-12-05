import "server-only";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { PDFParse } from "pdf-parse";

// DNS is resolved once, checked and pinned for the connection. Redirects are never followed.
export function publicSourceAddress(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 168].includes(b)) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && [18, 19, 51].includes(b)) || (a === 203 && b === 0));
  }
  return isIP(address) === 6 && /^[23][0-9a-f]{3}:/i.test(address) && !/^2001:(?:db8|0):|^2002:/i.test(address);
}
export async function readApprovedSource(rawURL: string, domains: string[]): Promise<string> {
  const url = new URL(rawURL);
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || !domains.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`))) throw new Error("Unapproved source URL.");
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some((entry) => !publicSourceAddress(entry.address))) throw new Error("Source address is not public.");
  const address = addresses[0];
  const { bytes, contentType } = await new Promise<{ bytes: Buffer; contentType: string }>((resolve, reject) => {
    const req = request(url, {
      method: "GET", headers: { Accept: "text/html,application/pdf,text/plain", "Accept-Encoding": "identity", "User-Agent": "IPOWEB-SourceVerifier/1.0" },
      family: address.family,
      lookup: (_host, _options, callback) => callback(null, address.address, address.family),
    }, (response) => {
      if (response.statusCode !== 200) { response.resume(); reject(new Error("Source unavailable.")); return; }
      const chunks: Buffer[] = []; let size = 0;
      response.on("data", (chunk: Buffer) => { size += chunk.length; if (size > 8 * 1024 * 1024) req.destroy(new Error("Source too large.")); else chunks.push(chunk); });
      response.on("error", reject);
      response.on("end", () => resolve({ bytes: Buffer.concat(chunks), contentType: response.headers["content-type"] || "" }));
    });
    const timer = setTimeout(() => req.destroy(new Error("Source timed out.")), 15000);
    req.on("close", () => clearTimeout(timer)); req.on("error", reject); req.end();
  });
  if (bytes.subarray(0, 5).toString() === "%PDF-") {
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try { const parsed = await parser.getText(); return parsed.pages.map((page) => `[Page ${page.num}]\n${page.text}`).join("\n").slice(0, 300000); }
    finally { await parser.destroy(); }
  }
  if (!/text\/(?:html|plain)|application\/xhtml\+xml/i.test(contentType)) throw new Error("Unsupported source document.");
  return bytes.toString("utf8").replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim().slice(0, 150000);
}
