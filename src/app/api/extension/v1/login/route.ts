import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";

import { db } from "@/db";
import { extensionAccounts, extensionAuthSessions } from "@/db/schema";
import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import {
  hashSessionToken,
  newSessionToken,
  sessionExpiresAt,
} from "@/lib/extension-v1-session";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { loginBodySchema, normalizeUsername } from "@/lib/extension-v1-validate";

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

  const parsed = loginBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithCors(request, { error: "Invalid credentials" }, { status: 400 });
  }

  try {
    const username = normalizeUsername(parsed.data.username);
    const account = await db.query.extensionAccounts.findFirst({
      where: eq(extensionAccounts.username, username),
    });
    if (!account) {
      return jsonWithCors(request, { error: "Invalid username or password" }, { status: 401 });
    }

    const ok = await bcrypt.compare(parsed.data.password, account.passwordHash);
    if (!ok) {
      return jsonWithCors(request, { error: "Invalid username or password" }, { status: 401 });
    }

    const sessionId = randomUUID();
    const plainToken = newSessionToken();
    const tokenHash = hashSessionToken(plainToken);
    const expiresAt = sessionExpiresAt();

    await db.insert(extensionAuthSessions).values({
      id: sessionId,
      accountId: account.id,
      tokenHash,
      expiresAt,
    });

    return jsonWithCors(request, {
      token: plainToken,
      username: account.username,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
