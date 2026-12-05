export const SUGGESTION_LIMITS = { name: 100, city: 100, email: 254, comment: 2000 } as const;
export const MAX_SUGGESTION_REPLIES = 100;
export type SuggestionFields = { name: string; city: string; email: string; comment: string };
export type PublicReply = { id: string; name: string; city: string; comment: string; createdAt: string };
export type PublicSuggestion = PublicReply & { replies: PublicReply[] };

export function validateSuggestion(record: Record<string, unknown>): SuggestionFields | string {
  const fields: SuggestionFields = { name: "", city: "", email: "", comment: "" };
  for (const field of Object.keys(SUGGESTION_LIMITS) as (keyof SuggestionFields)[]) {
    const value = record[field];
    if (typeof value !== "string" || !value.trim() || value.trim().length > SUGGESTION_LIMITS[field]) {
      return "Complete all fields within the allowed length limits.";
    }
    fields[field] = value.trim();
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) return "Enter a valid email address.";
  fields.email = fields.email.toLowerCase();
  return fields;
}
