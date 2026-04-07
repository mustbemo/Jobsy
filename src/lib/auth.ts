import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import { env } from "@/env";
import { authSchema, jobPreferences, profiles } from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    new URL(env.BETTER_AUTH_URL).origin,
    // Extension background calls POST /api/auth/sign-out with Origin: chrome-extension://…
    "chrome-extension://*",
  ],
  emailAndPassword: {
    enabled: true,
  },
  plugins: [nextCookies()],
  databaseHooks: {
    user: {
      create: {
        after: async (createdUser) => {
          await db.transaction(async (tx) => {
            await tx.insert(profiles).values({ userId: createdUser.id }).onConflictDoNothing();
            await tx
              .insert(jobPreferences)
              .values({
                userId: createdUser.id,
                desiredTitles: [],
                employmentTypes: [],
                preferredLocations: [],
                companySizes: [],
                industries: [],
              })
              .onConflictDoNothing();
          });
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
