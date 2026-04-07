import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";

import { db } from "@/db";
import {
  extensionAccounts,
  extensionAuthSessions,
  extensionSyncedData,
} from "@/db/schema";
import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import {
  hashSessionToken,
  newSessionToken,
  sessionExpiresAt,
} from "@/lib/extension-v1-session";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { normalizeUsername, registerBodySchema } from "@/lib/extension-v1-validate";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionV1CorsHeaders(request) });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithCors(request, { error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = registerBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithCors(
      request,
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  try {
    const username = normalizeUsername(parsed.data.username);
    const existing = await db.query.extensionAccounts.findFirst({
      where: eq(extensionAccounts.username, username),
    });
    if (existing) {
      return jsonWithCors(request, { error: "Username already taken" }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const accountId = randomUUID();
    const sessionId = randomUUID();
    const plainToken = newSessionToken();
    const tokenHash = hashSessionToken(plainToken);
    const expiresAt = sessionExpiresAt();

    await db.insert(extensionAccounts).values({
      id: accountId,
      username,
      passwordHash,
    });
    await db.insert(extensionSyncedData).values({
      accountId,
      encryptedPayload: null,
    });
    await db.insert(extensionAuthSessions).values({
      id: sessionId,
      accountId,
      tokenHash,
      expiresAt,
    });

    return jsonWithCors(request, {
      token: plainToken,
      username,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
