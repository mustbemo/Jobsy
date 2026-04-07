"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  educations,
  jobPreferences,
  profiles,
  userSkills,
  workExperiences,
} from "@/db/schema";
import { auth } from "@/lib/auth";

const basicsSchema = z.object({
  headline: z.string().max(280).optional(),
  summary: z.string().max(8000).optional(),
  phone: z.string().max(40).optional(),
  linkedinUrl: z.union([z.string().url().max(500), z.literal("")]).optional(),
  portfolioUrl: z.union([z.string().url().max(500), z.literal("")]).optional(),
  city: z.string().max(120).optional(),
  country: z.string().max(120).optional(),
  willingToRelocate: z.boolean(),
  yearsExperience: z.number().int().min(0).max(80).nullable().optional(),
  noticePeriodWeeks: z.number().int().min(0).max(104).nullable().optional(),
  workAuthorization: z.string().max(120).optional(),
});

const experienceItemSchema = z.object({
  company: z.string().min(1).max(200),
  title: z.string().min(1).max(200),
  employmentType: z.string().max(80).optional(),
  location: z.string().max(200).optional(),
  startDate: z.string().max(32).optional(),
  endDate: z.string().max(32).optional(),
  isCurrent: z.boolean(),
  description: z.string().max(8000).optional(),
});

const experienceSchema = z.object({
  items: z.array(experienceItemSchema).max(25),
});

const educationItemSchema = z.object({
  institution: z.string().min(1).max(200),
  degree: z.string().max(120).optional(),
  fieldOfStudy: z.string().max(200).optional(),
  startDate: z.string().max(32).optional(),
  endDate: z.string().max(32).optional(),
  isCurrent: z.boolean(),
  gpa: z.string().max(20).optional(),
  description: z.string().max(4000).optional(),
});

const educationSchema = z.object({
  items: z.array(educationItemSchema).max(25),
});

const skillItemSchema = z.object({
  name: z.string().min(1).max(120),
  category: z.string().max(80).optional(),
  years: z.number().int().min(0).max(60).nullable().optional(),
  level: z.string().max(40).optional(),
});

const skillsSchema = z.object({
  items: z.array(skillItemSchema).max(100),
});

const preferencesSchema = z.object({
  desiredTitles: z.array(z.string().max(120)).max(40),
  seniority: z.string().max(80).optional(),
  employmentTypes: z.array(z.string().max(40)).max(20),
  remotePreference: z.string().max(40).optional(),
  preferredLocations: z.array(z.string().max(120)).max(40),
  salaryMin: z.number().int().min(0).nullable().optional(),
  salaryMax: z.number().int().min(0).nullable().optional(),
  currency: z.string().max(8).optional(),
  companySizes: z.array(z.string().max(40)).max(20),
  industries: z.array(z.string().max(80)).max(40),
  equityInterest: z.boolean().nullable().optional(),
});

export type ActionResult =
  | { ok: true }
  | {
      ok: false;
      message: string;
      fieldErrors?: Record<string, string[] | undefined>;
    };

async function getSessionUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return session.user.id;
}

async function nextOnboardingStep(userId: string, completedStepIndex: number) {
  const target = completedStepIndex + 1;
  const current = await db
    .select({ s: profiles.onboardingStep })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const prev = current[0]?.s ?? 0;
  const onboardingStep = Math.max(prev, target);
  await db
    .update(profiles)
    .set({ onboardingStep, updatedAt: new Date() })
    .where(eq(profiles.userId, userId));
}

export async function saveBasicsStep(raw: unknown): Promise<ActionResult> {
  const userId = await getSessionUserId();
  const parsed = basicsSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Invalid basics", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;
  await db
    .update(profiles)
    .set({
      headline: d.headline?.trim() || null,
      summary: d.summary?.trim() || null,
      phone: d.phone?.trim() || null,
      linkedinUrl: d.linkedinUrl?.trim() || null,
      portfolioUrl: d.portfolioUrl?.trim() || null,
      city: d.city?.trim() || null,
      country: d.country?.trim() || null,
      willingToRelocate: d.willingToRelocate,
      yearsExperience: d.yearsExperience ?? null,
      noticePeriodWeeks: d.noticePeriodWeeks ?? null,
      workAuthorization: d.workAuthorization?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId));
  await nextOnboardingStep(userId, 0);
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function saveExperienceStep(raw: unknown): Promise<ActionResult> {
  const userId = await getSessionUserId();
  const parsed = experienceSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid experience",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  await db.delete(workExperiences).where(eq(workExperiences.userId, userId));
  if (parsed.data.items.length > 0) {
    await db.insert(workExperiences).values(
      parsed.data.items.map((row) => ({
        id: crypto.randomUUID(),
        userId,
        company: row.company,
        title: row.title,
        employmentType: row.employmentType?.trim() || null,
        location: row.location?.trim() || null,
        startDate: row.startDate?.trim() || null,
        endDate: row.isCurrent ? null : row.endDate?.trim() || null,
        isCurrent: row.isCurrent,
        description: row.description?.trim() || null,
      })),
    );
  }
  await nextOnboardingStep(userId, 1);
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function saveEducationStep(raw: unknown): Promise<ActionResult> {
  const userId = await getSessionUserId();
  const parsed = educationSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid education",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  await db.delete(educations).where(eq(educations.userId, userId));
  if (parsed.data.items.length > 0) {
    await db.insert(educations).values(
      parsed.data.items.map((row) => ({
        id: crypto.randomUUID(),
        userId,
        institution: row.institution,
        degree: row.degree?.trim() || null,
        fieldOfStudy: row.fieldOfStudy?.trim() || null,
        startDate: row.startDate?.trim() || null,
        endDate: row.isCurrent ? null : row.endDate?.trim() || null,
        isCurrent: row.isCurrent,
        gpa: row.gpa?.trim() || null,
        description: row.description?.trim() || null,
      })),
    );
  }
  await nextOnboardingStep(userId, 2);
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function saveSkillsStep(raw: unknown): Promise<ActionResult> {
  const userId = await getSessionUserId();
  const parsed = skillsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid skills",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  await db.delete(userSkills).where(eq(userSkills.userId, userId));
  if (parsed.data.items.length > 0) {
    await db.insert(userSkills).values(
      parsed.data.items.map((row) => ({
        id: crypto.randomUUID(),
        userId,
        name: row.name,
        category: row.category?.trim() || null,
        years: row.years ?? null,
        level: row.level?.trim() || null,
      })),
    );
  }
  await nextOnboardingStep(userId, 3);
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function savePreferencesStep(raw: unknown): Promise<ActionResult> {
  const userId = await getSessionUserId();
  const parsed = preferencesSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid preferences",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const d = parsed.data;
  await db
    .update(jobPreferences)
    .set({
      desiredTitles: d.desiredTitles,
      seniority: d.seniority?.trim() || null,
      employmentTypes: d.employmentTypes,
      remotePreference: d.remotePreference?.trim() || null,
      preferredLocations: d.preferredLocations,
      salaryMin: d.salaryMin ?? null,
      salaryMax: d.salaryMax ?? null,
      currency: d.currency?.trim() || "USD",
      companySizes: d.companySizes,
      industries: d.industries,
      equityInterest: d.equityInterest ?? null,
      updatedAt: new Date(),
    })
    .where(eq(jobPreferences.userId, userId));
  await nextOnboardingStep(userId, 4);
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function completeOnboarding(redirectTo?: string): Promise<never> {
  const userId = await getSessionUserId();
  await db
    .update(profiles)
    .set({
      onboardingStep: 6,
      onboardingCompletedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId));
  revalidatePath("/");
  revalidatePath("/onboarding");
  const target = redirectTo === "extension" ? "/api/extension/auth-done" : "/";
  redirect(target);
}
