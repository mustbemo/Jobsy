import { UTApi } from "uploadthing/server";
import { z } from "zod";

import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { resolveExtensionBearerAccount } from "@/lib/extension-v1-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  key: z.string().trim().min(1, "Missing file key"),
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
      return jsonWithCors(
        request,
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 },
      );
    }

    const utapi = new UTApi();
    await utapi.deleteFiles(parsed.data.key);
    return jsonWithCors(request, { ok: true });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
