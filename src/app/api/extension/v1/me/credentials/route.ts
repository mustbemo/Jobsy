import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { db } from "@/db";
import { extensionAccounts } from "@/db/schema";
import { jsonWithCors, extensionV1CorsHeaders } from "@/lib/extension-v1-cors";
import { extensionV1ServerError } from "@/lib/extension-v1-server-error";
import { resolveExtensionBearerAccount } from "@/lib/extension-v1-session";
import { normalizeUsername } from "@/lib/extension-v1-validate";

export const dynamic = "force-dynamic";

const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(32)
  .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores");

const putBodySchema = z.object({
  currentPassword: z.string().min(1, "Current password required"),
  newUsername: z.string().optional(),
  newPassword: z.string().optional(),
});

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: extensionV1CorsHeaders(request) });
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
      return jsonWithCors(
        request,
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 },
      );
    }

    const { currentPassword, newUsername, newPassword } = parsed.data;
    const account = resolved.account;

    const ok = await bcrypt.compare(currentPassword, account.passwordHash);
    if (!ok) {
      return jsonWithCors(request, { error: "Current password is incorrect" }, { status: 401 });
    }

    let nextUsername = account.username;
    let usernameParsed: string | undefined;
    if (newUsername !== undefined && newUsername.trim() !== "") {
      const u = usernameSchema.safeParse(newUsername);
      if (!u.success) {
        return jsonWithCors(request, { error: u.error.issues[0]?.message ?? "Invalid username" }, { status: 400 });
      }
      usernameParsed = u.data;
    }

    const normDesired = usernameParsed !== undefined ? normalizeUsername(usernameParsed) : account.username;
    const wantsUsernameChange = usernameParsed !== undefined && normDesired !== account.username;

    const passTrim = newPassword?.trim() ?? "";
    const wantsPasswordChange = passTrim.length > 0;
    if (wantsPasswordChange && passTrim.length < 8) {
      return jsonWithCors(request, { error: "New password must be at least 8 characters" }, { status: 400 });
    }

    if (!wantsUsernameChange && !wantsPasswordChange) {
      return jsonWithCors(request, { error: "Provide a new username or new password" }, { status: 400 });
    }

    if (wantsUsernameChange) {
      const clash = await db.query.extensionAccounts.findFirst({
        where: and(eq(extensionAccounts.username, normDesired), ne(extensionAccounts.id, account.id)),
      });
      if (clash) {
        return jsonWithCors(request, { error: "Username already taken" }, { status: 409 });
      }
      await db
        .update(extensionAccounts)
        .set({ username: normDesired })
        .where(eq(extensionAccounts.id, account.id));
      nextUsername = normDesired;
    }

    if (wantsPasswordChange) {
      const passwordHash = await bcrypt.hash(passTrim, 12);
      await db
        .update(extensionAccounts)
        .set({ passwordHash })
        .where(eq(extensionAccounts.id, account.id));
    }

    return jsonWithCors(request, { ok: true, username: nextUsername });
  } catch (err) {
    return extensionV1ServerError(request, err);
  }
}
