import { z } from "zod";

const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(32)
  .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128);

export const registerBodySchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
});

export const loginBodySchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}
