import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    /** Optional; extension users bring their own key. Server-side resume extraction uses this when set. */
    OPENROUTER_API_KEY: z.string().optional().default(""),
    DATABASE_URL: z.string().min(1),
    /** Referer sent to OpenRouter for resume extraction (any stable URL is fine). */
    OPENROUTER_HTTP_REFERER: z.string().url().optional().default("http://localhost:3000"),
    /** From [UploadThing](https://uploadthing.com/) dashboard (v7 token). */
    UPLOADTHING_TOKEN: z
      .string()
      .min(1)
      .transform((s) => s.replace(/^['"]|['"]$/g, "")),
  },
  experimental__runtimeEnv: process.env,
});
