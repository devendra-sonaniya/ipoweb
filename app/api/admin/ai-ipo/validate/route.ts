import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON, engineFailure } from "@/lib/ipoEngineSecurity";
import { validateEngineFields } from "@/lib/ipoEngineValidation";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try { await requireAdmin(request); const body = await boundedJSON(request); const result = validateEngineFields(body.fields); return Response.json(result, { status: result.errors.length ? 422 : 200, headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return engineFailure(error, "validate"); }
}
