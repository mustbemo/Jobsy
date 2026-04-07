import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    /** Optional; extension users bring their own key. */
    OPENROUTER_API_KEY: z.string().optional().default(""),
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.string().url(),
  },
  experimental__runtimeEnv: process.env,
});
