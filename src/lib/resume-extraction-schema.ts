import { z } from "zod";

/** Model output — all fields optional so partial parses still apply. */
export const extractedResumeSchema = z.object({
  basics: z
    .object({
      headline: z.string().optional(),
      summary: z.string().optional(),
      phone: z.string().optional(),
      linkedinUrl: z.string().optional(),
      portfolioUrl: z.string().optional(),
      city: z.string().optional(),
      country: z.string().optional(),
      willingToRelocate: z.boolean().optional(),
      yearsExperience: z.union([z.string(), z.number()]).optional(),
      noticePeriodWeeks: z.union([z.string(), z.number()]).optional(),
      workAuthorization: z.string().optional(),
    })
    .optional(),
  experiences: z
    .array(
      z.object({
        company: z.string().optional(),
        title: z.string().optional(),
        employmentType: z.string().optional(),
        location: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        isCurrent: z.boolean().optional(),
        description: z.string().optional(),
      }),
    )
    .optional(),
  educations: z
    .array(
      z.object({
        institution: z.string().optional(),
        degree: z.string().optional(),
        fieldOfStudy: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        isCurrent: z.boolean().optional(),
        gpa: z.string().optional(),
        description: z.string().optional(),
      }),
    )
    .optional(),
  skills: z
    .array(
      z.object({
        name: z.string().optional(),
        category: z.string().optional(),
        years: z.union([z.string(), z.number()]).optional(),
        level: z.string().optional(),
      }),
    )
    .optional(),
  preferences: z
    .object({
      desiredTitles: z.union([z.string(), z.array(z.string())]).optional(),
      seniority: z.string().optional(),
      employmentTypes: z.union([z.string(), z.array(z.string())]).optional(),
      remotePreference: z.string().optional(),
      preferredLocations: z.union([z.string(), z.array(z.string())]).optional(),
      salaryMin: z.union([z.string(), z.number()]).optional(),
      salaryMax: z.union([z.string(), z.number()]).optional(),
      currency: z.string().optional(),
      companySizes: z.union([z.string(), z.array(z.string())]).optional(),
      industries: z.union([z.string(), z.array(z.string())]).optional(),
      equityInterest: z.boolean().optional(),
    })
    .optional(),
});

export type ExtractedResume = z.infer<typeof extractedResumeSchema>;
