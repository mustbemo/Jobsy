import { UTApi, UTFile } from "uploadthing/server";

import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { resolveExtensionBearerAccount } from "@/lib/extension-v1-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 8 * 1024 * 1024;

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionV1CorsHeaders(request) });
}

export async function POST(request: Request) {
  try {
    const resolved = await resolveExtensionBearerAccount(request);
    if (!resolved) {
      return jsonWithCors(request, { error: "Unauthorized" }, { status: 401 });
    }

    const form = await request.formData();
    const entry = form.get("file");
    if (!(entry instanceof File)) {
      return jsonWithCors(request, { error: "Expected multipart field \"file\"" }, { status: 400 });
    }

    if (entry.size > MAX_BYTES) {
      return jsonWithCors(request, { error: "File too large (max 8MB)" }, { status: 400 });
    }

    const buf = Buffer.from(await entry.arrayBuffer());
    const name = entry.name || "resume.bin";

    const utapi = new UTApi();
    const result = await utapi.uploadFiles(new UTFile([buf], name));

    type UploadOut = { data: { ufsUrl: string; url: string; key: string; name: string } | null; error: unknown };
    const out = result as UploadOut;
    if (out.error || !out.data) {
      return jsonWithCors(request, { error: "Could not upload file to storage" }, { status: 502 });
    }

    const fileUrl = out.data.ufsUrl || out.data.url;
    return jsonWithCors(request, {
      fileUrl,
      fileName: out.data.name || name,
      key: out.data.key,
    });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
