import type {
  OnboardingEducationRow,
  OnboardingExperienceRow,
  OnboardingFormBasics,
  OnboardingFormSnapshot,
  OnboardingPreferences,
  OnboardingSkillRow,
} from "./onboarding-dev-prefill";
import { emptyOnboardingFormSnapshot } from "./onboarding-dev-prefill";
import type { ExtractedResume } from "./resume-extraction-schema";

function str(v: string | number | undefined | null): string {
  if (v === undefined || v === null) return "";
  return String(v).trim();
}

function linesField(v: string | string[] | undefined): string {
  if (v === undefined) return "";
  if (Array.isArray(v)) return v.map((x) => x.trim()).filter(Boolean).join("\n");
  return v.trim();
}

function commaField(v: string | string[] | undefined): string {
  if (v === undefined) return "";
  if (Array.isArray(v)) return v.map((x) => x.trim()).filter(Boolean).join(", ");
  return v.trim();
}

function mergeBasics(current: OnboardingFormBasics, ext: ExtractedResume["basics"]): OnboardingFormBasics {
  if (!ext) return current;
  const pick = (next: string, prev: string) => (next !== "" ? next : prev);
  return {
    headline: pick(str(ext.headline), current.headline),
    summary: pick(str(ext.summary), current.summary),
    phone: pick(str(ext.phone), current.phone),
    linkedinUrl: pick(str(ext.linkedinUrl), current.linkedinUrl),
    portfolioUrl: pick(str(ext.portfolioUrl), current.portfolioUrl),
    city: pick(str(ext.city), current.city),
    country: pick(str(ext.country), current.country),
    willingToRelocate:
      ext.willingToRelocate === undefined ? current.willingToRelocate : Boolean(ext.willingToRelocate),
    yearsExperience: pick(str(ext.yearsExperience), current.yearsExperience),
    noticePeriodWeeks: pick(str(ext.noticePeriodWeeks), current.noticePeriodWeeks),
    workAuthorization: pick(str(ext.workAuthorization), current.workAuthorization),
  };
}

function normalizeExperience(
  rows: NonNullable<ExtractedResume["experiences"]>,
): OnboardingExperienceRow[] {
  return rows
    .filter((r) => str(r.company) && str(r.title))
    .map((r) => ({
      company: str(r.company),
      title: str(r.title),
      employmentType: str(r.employmentType),
      location: str(r.location),
      startDate: str(r.startDate),
      endDate: str(r.endDate),
      isCurrent: Boolean(r.isCurrent),
      description: str(r.description),
    }));
}

function normalizeEducation(
  rows: NonNullable<ExtractedResume["educations"]>,
): OnboardingEducationRow[] {
  return rows
    .filter((r) => str(r.institution))
    .map((r) => ({
      institution: str(r.institution),
      degree: str(r.degree),
      fieldOfStudy: str(r.fieldOfStudy),
      startDate: str(r.startDate),
      endDate: str(r.endDate),
      isCurrent: Boolean(r.isCurrent),
      gpa: str(r.gpa),
      description: str(r.description),
    }));
}

function normalizeSkills(rows: NonNullable<ExtractedResume["skills"]>): OnboardingSkillRow[] {
  return rows
    .filter((r) => str(r.name))
    .map((r) => ({
      name: str(r.name),
      category: str(r.category),
      years: str(r.years),
      level: str(r.level),
    }));
}

function mergeExperiences(
  current: OnboardingExperienceRow[],
  ext: ExtractedResume["experiences"],
): OnboardingExperienceRow[] {
  if (!ext?.length) return current;
  const next = normalizeExperience(ext);
  return next.length ? next : current;
}

function mergeEducations(
  current: OnboardingEducationRow[],
  ext: ExtractedResume["educations"],
): OnboardingEducationRow[] {
  if (!ext?.length) return current;
  const next = normalizeEducation(ext);
  return next.length ? next : current;
}

function mergeSkills(current: OnboardingSkillRow[], ext: ExtractedResume["skills"]): OnboardingSkillRow[] {
  if (!ext?.length) return current;
  const next = normalizeSkills(ext);
  return next.length ? next : current;
}

function mergePreferences(
  current: OnboardingPreferences,
  ext: ExtractedResume["preferences"],
): OnboardingPreferences {
  if (!ext) return current;
  const pick = (next: string, prev: string) => (next !== "" ? next : prev);
  const dt = linesField(ext.desiredTitles);
  const pl = linesField(ext.preferredLocations);
  const et = commaField(ext.employmentTypes);
  const cs = commaField(ext.companySizes);
  const ind = commaField(ext.industries);
  return {
    desiredTitles: pick(dt, current.desiredTitles),
    seniority: pick(str(ext.seniority), current.seniority),
    employmentTypes: pick(et, current.employmentTypes),
    remotePreference: pick(str(ext.remotePreference), current.remotePreference),
    preferredLocations: pick(pl, current.preferredLocations),
    salaryMin: pick(str(ext.salaryMin), current.salaryMin),
    salaryMax: pick(str(ext.salaryMax), current.salaryMax),
    currency: pick(str(ext.currency), current.currency) || current.currency || "USD",
    companySizes: pick(cs, current.companySizes),
    industries: pick(ind, current.industries),
    equityInterest:
      ext.equityInterest === undefined ? current.equityInterest : Boolean(ext.equityInterest),
  };
}

/** Merges AI extraction into the current onboarding draft (non-destructive for empty model fields). */
export function mergeExtractedIntoOnboardingForm(
  current: OnboardingFormSnapshot,
  extracted: ExtractedResume,
): OnboardingFormSnapshot {
  const base = current ?? emptyOnboardingFormSnapshot();
  return {
    basics: mergeBasics(base.basics, extracted.basics),
    experiences: mergeExperiences(base.experiences, extracted.experiences),
    educations: mergeEducations(base.educations, extracted.educations),
    skills: mergeSkills(base.skills, extracted.skills),
    preferences: mergePreferences(base.preferences, extracted.preferences),
    resumeFile: base.resumeFile,
  };
}
