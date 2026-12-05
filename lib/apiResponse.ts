/** Read API responses without mistaking a Next.js error page for JSON. */
export async function readAPIResponse<T = Record<string, unknown>>(response: Response): Promise<T> {
  const ok = response.ok;
  const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  const context = `${response.url || "/api/ipos"} (HTTP ${response.status})`;
  if (contentType !== "application/json" && !contentType?.endsWith("+json")) {
    throw new Error(`${context} returned ${contentType || "no Content-Type"}, expected JSON. ${response.status === 404 ? "API route not found." : "The server returned a non-JSON response; check the server logs."}`);
  }
  let data: T;
  try {
    data = await response.json() as T;
  } catch {
    throw new Error(`${context} returned invalid JSON.`);
  }
  if (!ok) {
    const error = data as { message?: unknown; error?: unknown } | null;
    const message = error?.message ?? error?.error;
    throw new Error(typeof message === "string" ? message : `${context} failed.`);
  }
  return data;
}
