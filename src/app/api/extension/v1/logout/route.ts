import { eq } from "drizzle-orm";

import { db } from "@/db";
import { extensionAuthSessions } from "@/db/schema";
import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { resolveExtensionBearerAccount } from "@/lib/extension-v1-session";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionV1CorsHeaders(request) });
}

export async function POST(request: Request) {
  try {
    const resolved = await resolveExtensionBearerAccount(request);
    if (!resolved) {
      return jsonWithCors(request, { ok: true });
    }

    await db.delete(extensionAuthSessions).where(eq(extensionAuthSessions.id, resolved.sessionId));
    return jsonWithCors(request, { ok: true });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
