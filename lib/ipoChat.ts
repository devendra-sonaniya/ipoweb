import { ENGINE_FIELDS, type EngineFields, type FieldEvidence } from "./ipoEngineValidation";

export type ChatSourceLink = { url: string; kind: "NSE" | "BSE" | "DRHP" | "RHP" | "OTHER" };
export type ChatConflict = { field: string; current: string; proposed: string; evidence?: FieldEvidence };
export const SOURCE_UNAVAILABLE = "Approved source unavailable. Add an NSE/BSE/DRHP/RHP source link or provide the IPO data directly in chat.";

export function chatSourceLink(value: string, kind?: ChatSourceLink["kind"]): ChatSourceLink {
  const url = new URL(value.trim());
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || url.href.length > 2048 || !url.hostname.includes(".") || /^[\d.]+$/.test(url.hostname) || url.hostname.includes(":")) throw new Error("Use a public HTTPS source link without credentials or a custom port.");
  const exchange = /(^|\.)nseindia\.com$/.test(url.hostname) ? "NSE" : /(^|\.)bseindia\.com$/.test(url.hostname) ? "BSE" : undefined;
  const document = /drhp/i.test(url.pathname) ? "DRHP" : /rhp/i.test(url.pathname) ? "RHP" : undefined;
  const resolved = exchange || kind || document;
  if (!resolved || (!["DRHP", "RHP", "OTHER"].includes(resolved) && !exchange)) throw new Error("For a non-exchange link, select DRHP/RHP or explicitly approve Other source in Add Source Link.");
  url.hash = "";
  return { url: url.href, kind: resolved };
}

export function linksInMessage(message: string): ChatSourceLink[] {
  return [...message.matchAll(/https?:\/\/[^\s<>"']+/gi)].map(([url]) => chatSourceLink(url.replace(/[),.;]+$/, ""), /\bDRHP\b/i.test(message) ? "DRHP" : /\bRHP\b/i.test(message) ? "RHP" : undefined));
}

// Routing only; Astra still parses and normalizes the IPO schema in the existing engine.
export function chatTask(message: string, hasContext: boolean) {
  const raw = /(?:^|[\n,{])\s*(?:["']?(?:IPO\s*name|name|type|price\s*band|priceBand|lot\s*size|lotSize|issue\s*size|open\s*date|close\s*date|registrar|lead\s*manager|fresh\s*issue|OFS)["']?\s*[:=])/i.test(message)
    || (requestedFieldChanges(message).size > 0 && /\d|\b(?:to|as|ko)\b/i.test(message))
    || (/\b(?:fill|parse|normalize|map|bhar)\b/i.test(message) && message.length > 200 && /\d/.test(message) && !/https?:\/\//i.test(message));
  const research = /\b(?:verify|research|search|find|check|compare|collect|fetch|dhundho|dhoondo)\b|\b(?:NSE|BSE|RHP|DRHP)\s+se\b/i.test(message);
  const suppliedOnly = /(?:only|just|simply)\s+(?:fill|parse|normalize|map|use)|(?:fill|parse|map|use).{0,30}(?:supplied|provided|pasted|this data)|(?:no|without|do not|don't)\s+(?:external\s+)?(?:research|search)/i.test(message);
  const preview = /^(?:(?:ab|now|please)\s+)?(?:preview(?:\s+dikhao)?|show\s+(?:the\s+)?preview)[.!?\s]*$/i.test(message);
  const save = /^(?:(?:ab|now|please)\s+)?save(?:\s+(?:kar\s+do|it|this|the\s+IPO))?[.!?\s]*$/i.test(message);
  const missing = /^(?:missing\s+fields\s*(?:batao|dikhao)?|(?:show|list|find)\s+(?:the\s+)?missing\s+fields)[.!?\s]*$/i.test(message);
  const scope = /\bNSE\b/i.test(message) && !/\bBSE\b/i.test(message) ? "NSE" : /\bBSE\b/i.test(message) && !/\bNSE\b/i.test(message) ? "BSE" : "DEFAULT";
  return { raw, preview, save, missing, scope, research: !preview && !save && !missing && !suppliedOnly && (!raw || research) && (research || (!hasContext && /\b(?:IPO|data|fill|bhar)\b/i.test(message))) };
}

export function requestedFieldChanges(message: string) {
  if (!/\b(?:change|update|replace|set|badal|badlo|karo.*update)\b/i.test(message) || /\b(?:verify|check|compare|do not|don't|mat)\b/i.test(message)) return new Set<string>();
  const normalized = message.toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases: Record<string, string[]> = { offerForSale: ["ofs"], companyOverview: ["companyoverview", "businessoverview"], priceBand: ["priceband"], name: ["iponame", "companyname"] };
  return new Set(ENGINE_FIELDS.filter((key) => (aliases[key] || [key.toLowerCase()]).some((alias) => normalized.includes(alias))));
}

export function mergeChatFields(current: EngineFields, incoming: EngineFields, evidence: Record<string, FieldEvidence>, instruction: string, protectedFields: string[] = []) {
  const fields = { ...current };
  const conflicts: ChatConflict[] = [];
  const accepted: string[] = [];
  const changes = requestedFieldChanges(instruction);
  for (const [field, proposed] of Object.entries(incoming)) {
    if (!proposed) continue;
    const present = fields[field] || "";
    if (present !== proposed && (present || protectedFields.includes(field)) && !changes.has(field)) {
      conflicts.push({ field, current: present, proposed, evidence: evidence[field] });
    } else {
      fields[field] = proposed;
      accepted.push(field);
    }
  }
  return { fields, conflicts, accepted };
}
