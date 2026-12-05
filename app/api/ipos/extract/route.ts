import { NextResponse } from "next/server";
import { adminAuthFailure } from "@/lib/adminAuth";
import { extractIPOFieldsWithAI } from "@/lib/ipoAIExtractor";
import type { IPOExtractionInputType } from "@/lib/ipoTextExtractor";

export const runtime = "nodejs";

const MAX_TEXT_SIZE = 250_000;

export async function extractSource(
  pages: Array<{ page?: number; text: string }>,
  inputType: IPOExtractionInputType,
  semanticExtractor = extractIPOFieldsWithAI
) {
  return semanticExtractor(pages, inputType);
}

export async function POST(request: Request) {
  const unauthorized = await adminAuthFailure(request);
  if (unauthorized) return unauthorized;

  try {
    const formData = await request.formData();
    const inputType = formData.get("inputType");

    if (inputType === "TEXT") {
      const text = formData.get("text");
      if (typeof text !== "string" || !text.trim()) {
        return NextResponse.json({ message: "Paste verified IPO text before extracting." }, { status: 400 });
      }
      if (text.length > MAX_TEXT_SIZE) {
        return NextResponse.json({ message: "Pasted text is too large." }, { status: 413 });
      }
      const extraction = await extractSource([{ text }], "TEXT");
      if (extraction.fields.length === 0) {
        return NextResponse.json({ message: "No recognized IPO fields were found in the pasted text." }, { status: 422 });
      }
      return NextResponse.json(extraction);
    }

    return NextResponse.json({ message: "File upload is no longer supported. Add an NSE/BSE/DRHP/RHP source link or provide IPO data in Astra chat." }, { status: 400 });
  } catch (error) {
    console.error("IPO SOURCE EXTRACTION ERROR:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ message: "Unable to extract this source. Verify the source text and try again." }, { status: 422 });
  }
}
