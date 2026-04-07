import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  educations,
  jobPreferences,
  profiles,
  userSkills,
  workExperiences,
} from "@/db/schema";

export async function ensureCandidateProfile(userId: string) {
  await db.insert(profiles).values({ userId }).onConflictDoNothing();
  await db
    .insert(jobPreferences)
    .values({
      userId,
      desiredTitles: [],
      employmentTypes: [],
      preferredLocations: [],
      companySizes: [],
      industries: [],
    })
    .onConflictDoNothing();
}

export async function getProfile(userId: string) {
  const [row] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function getWorkExperiences(userId: string) {
  return db
    .select()
    .from(workExperiences)
    .where(eq(workExperiences.userId, userId))
    .orderBy(asc(workExperiences.createdAt));
}

export async function getEducations(userId: string) {
  return db
    .select()
    .from(educations)
    .where(eq(educations.userId, userId))
    .orderBy(asc(educations.createdAt));
}

export async function getUserSkills(userId: string) {
  return db.select().from(userSkills).where(eq(userSkills.userId, userId));
}

export async function getJobPreferences(userId: string) {
  const [row] = await db
    .select()
    .from(jobPreferences)
    .where(eq(jobPreferences.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function loadOnboardingState(userId: string) {
  await ensureCandidateProfile(userId);
  const [profile, experiences, educationRows, skills, prefs] = await Promise.all([
    getProfile(userId),
    getWorkExperiences(userId),
    getEducations(userId),
    getUserSkills(userId),
    getJobPreferences(userId),
  ]);
  if (!profile || !prefs) {
    throw new Error("Candidate profile could not be loaded");
  }
  return {
    profile,
    experiences,
    educations: educationRows,
    skills,
    preferences: prefs,
  };
}
