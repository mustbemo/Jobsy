import { and, eq, gt } from "drizzle-orm";
import { createHash, randomBytes } from "crypto";

import { db } from "@/db";
import { extensionAuthSessions } from "@/db/schema";

const SESSION_DAYS = 30;

export function hashSessionToken(plainToken: string): string {
  return createHash("sha256").update(plainToken, "utf8").digest("hex");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sessionExpiresAt(): Date {
  const d = new Date();
  d.setDate(d.getDate() + SESSION_DAYS);
  return d;
}

export async function resolveExtensionBearerAccount(request: Request): Promise<{
  account: { id: string; username: string; passwordHash: string; createdAt: Date };
  sessionId: string;
} | null> {
  const auth = request.headers.get("authorization");
  const m = auth?.match(/^Bearer\s+(.+)$/i);
  if (!m?.[1]?.trim()) return null;
  const tokenHash = hashSessionToken(m[1].trim());
  const now = new Date();

  const row = await db.query.extensionAuthSessions.findFirst({
    where: and(
      eq(extensionAuthSessions.tokenHash, tokenHash),
      gt(extensionAuthSessions.expiresAt, now),
    ),
    with: { account: true },
  });
  if (!row?.account) return null;
  return { account: row.account, sessionId: row.id };
}
