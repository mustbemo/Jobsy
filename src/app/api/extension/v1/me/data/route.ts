import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { extensionSyncedData } from "@/db/schema";
import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { resolveExtensionBearerAccount } from "@/lib/extension-v1-session";

export const dynamic = "force-dynamic";

const putBodySchema = z.object({
  encryptedPayload: z.string().min(1).max(2_000_000),
});

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionV1CorsHeaders(request) });
}

export async function GET(request: Request) {
  try {
    const resolved = await resolveExtensionBearerAccount(request);
    if (!resolved) {
      return jsonWithCors(request, { error: "Unauthorized" }, { status: 401 });
    }

    const row = await db.query.extensionSyncedData.findFirst({
      where: eq(extensionSyncedData.accountId, resolved.account.id),
    });

    return jsonWithCors(request, {
      encryptedPayload: row?.encryptedPayload ?? null,
      updatedAt: row?.updatedAt?.toISOString() ?? null,
    });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}

export async function PUT(request: Request) {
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

    const parsed = putBodySchema.safeParse(body);
    if (!parsed.success) {
      return jsonWithCors(request, { error: "Invalid encryptedPayload" }, { status: 400 });
    }

    await db
      .insert(extensionSyncedData)
      .values({
        accountId: resolved.account.id,
        encryptedPayload: parsed.data.encryptedPayload,
      })
      .onConflictDoUpdate({
        target: extensionSyncedData.accountId,
        set: {
          encryptedPayload: parsed.data.encryptedPayload,
          updatedAt: new Date(),
        },
      });

    return jsonWithCors(request, { ok: true });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}

