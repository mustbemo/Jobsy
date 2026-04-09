import { z } from "zod";

import { isAllowedUploadThingFileUrl } from "@/lib/allowed-uploadthing-url";
import { extractPlainTextFromResume } from "@/lib/extract-resume-text";
import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { resolveExtensionBearerAccount } from "@/lib/extension-v1-session";
import { extractStructuredProfileFromResume } from "@/lib/openrouter-resume-extract";
import { extractedResumeSchema } from "@/lib/resume-extraction-schema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({
  fileUrl: z.string().url(),
  fileName: z.string().min(1).max(512),
});

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionV1CorsHeaders(request) });
}

export async function POST(request: Request) {
  try {
    const resolved = await resolveExtensionBearerAccount(request);
    if (!resolved) {
      return jsonWithCors(request, { error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonWithCors(request, { error: "Invalid JSON" }, { status: 400 });
    }

    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return jsonWithCors(request, { error: "Invalid request" }, { status: 400 });
    }

    const { fileUrl, fileName } = parsed.data;
    if (!isAllowedUploadThingFileUrl(fileUrl)) {
      return jsonWithCors(request, { error: "Unsupported file URL" }, { status: 400 });
    }

    let fileRes: Response;
    try {
      fileRes = await fetch(fileUrl);
    } catch {
      return jsonWithCors(request, { error: "Could not download the uploaded file." }, { status: 502 });
    }

    if (!fileRes.ok) {
      return jsonWithCors(request, { error: "Could not download the uploaded file." }, { status: 502 });
    }

    const buf = Buffer.from(await fileRes.arrayBuffer());
    if (buf.byteLength > 12 * 1024 * 1024) {
      return jsonWithCors(request, { error: "File is too large to process." }, { status: 400 });
    }

    const { text, error: parseErr } = await extractPlainTextFromResume(buf, fileName);
    if (parseErr || !text) {
      return jsonWithCors(
        request,
        { error: parseErr ?? "No text extracted from this file." },
        { status: 422 },
      );
    }

    try {
      const extracted = await extractStructuredProfileFromResume(text);
      const safe = extractedResumeSchema.parse(extracted);
      return jsonWithCors(request, { extracted: safe });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Extraction failed";
      return jsonWithCors(request, { error: message }, { status: 502 });
    }
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
