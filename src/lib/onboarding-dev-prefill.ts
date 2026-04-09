export type OnboardingFormBasics = {
  headline: string;
  summary: string;
  phone: string;
  linkedinUrl: string;
  portfolioUrl: string;
  city: string;
  country: string;
  willingToRelocate: boolean;
  yearsExperience: string;
  noticePeriodWeeks: string;
  workAuthorization: string;
};

export type OnboardingExperienceRow = {
  company: string;
  title: string;
  employmentType: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
};

export type OnboardingEducationRow = {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  gpa: string;
  description: string;
};

export type OnboardingSkillRow = {
  name: string;
  category: string;
  years: string;
  level: string;
};

export type OnboardingPreferences = {
  desiredTitles: string;
  seniority: string;
  employmentTypes: string;
  remotePreference: string;
  preferredLocations: string;
  salaryMin: string;
  salaryMax: string;
  currency: string;
  companySizes: string;
  industries: string;
  equityInterest: boolean;
};

/** Stored after a successful UploadThing upload; used to show/remove/replace the file on the Resume step. */
export type OnboardingResumeFile = {
  fileUrl: string;
  fileName: string;
  /** UploadThing file key — required for server-side delete. */
  key: string;
};

export type OnboardingFormSnapshot = {
  basics: OnboardingFormBasics;
  experiences: OnboardingExperienceRow[];
  educations: OnboardingEducationRow[];
  skills: OnboardingSkillRow[];
  preferences: OnboardingPreferences;
  resumeFile?: OnboardingResumeFile;
};

function isDev() {
  return process.env.NODE_ENV === "development";
}

export function emptyOnboardingFormSnapshot(): OnboardingFormSnapshot {
  return {
    basics: {
      headline: "",
      summary: "",
      phone: "",
      linkedinUrl: "",
      portfolioUrl: "",
      city: "",
      country: "",
      willingToRelocate: false,
      yearsExperience: "",
      noticePeriodWeeks: "",
      workAuthorization: "",
    },
    experiences: [
      {
        company: "",
        title: "",
        employmentType: "",
        location: "",
        startDate: "",
        endDate: "",
        isCurrent: false,
        description: "",
      },
    ],
    educations: [
      {
        institution: "",
        degree: "",
        fieldOfStudy: "",
        startDate: "",
        endDate: "",
        isCurrent: false,
        gpa: "",
        description: "",
      },
    ],
    skills: [
      {
        name: "",
        category: "",
        years: "",
        level: "",
      },
    ],
    preferences: {
      desiredTitles: "",
      seniority: "",
      employmentTypes: "",
      remotePreference: "",
      preferredLocations: "",
      salaryMin: "",
      salaryMax: "",
      currency: "USD",
      companySizes: "",
      industries: "",
      equityInterest: false,
    },
    resumeFile: undefined,
  };
}

function hasAnyExperience(rows: OnboardingExperienceRow[]) {
  return rows.some((r) => r.company.trim() && r.title.trim());
}

function hasAnyEducation(rows: OnboardingEducationRow[]) {
  return rows.some((r) => r.institution.trim());
}

function hasAnySkill(rows: OnboardingSkillRow[]) {
  return rows.some((r) => r.name.trim());
}

/** Sample data for local onboarding testing (NODE_ENV=development or force). */
export function applyOnboardingDevPrefill(
  input: OnboardingFormSnapshot,
  options?: { force?: boolean },
): OnboardingFormSnapshot {
  if (!options?.force && !isDev()) {
    return input;
  }

  const basics: OnboardingFormBasics = {
    headline: input.basics.headline || "Senior full-stack engineer",
    summary:
      input.basics.summary ||
      "Product-minded engineer with 6+ years shipping web apps, APIs, and design systems. Comfortable owning features end-to-end.",
    phone: input.basics.phone || "+1 555 010 2030",
    linkedinUrl:
      input.basics.linkedinUrl || "https://www.linkedin.com/in/example-profile",
    portfolioUrl: input.basics.portfolioUrl || "https://github.com/example",
    city: input.basics.city || "Singapore",
    country: input.basics.country || "Singapore",
    willingToRelocate: input.basics.willingToRelocate,
    yearsExperience: input.basics.yearsExperience || "6",
    noticePeriodWeeks: input.basics.noticePeriodWeeks || "4",
    workAuthorization:
      input.basics.workAuthorization || "Citizen / authorized to work",
  };

  const experiences: OnboardingExperienceRow[] = hasAnyExperience(
    input.experiences,
  )
    ? input.experiences
    : [
        {
          company: "Northwind Labs",
          title: "Staff Software Engineer",
          employmentType: "Full-time",
          location: "Singapore (remote)",
          startDate: "2021-04",
          endDate: "",
          isCurrent: true,
          description:
            "Led migration to Next.js App Router, owned auth and billing services, mentored junior engineers.",
        },
        {
          company: "Acme Startup",
          title: "Software Engineer",
          employmentType: "Full-time",
          location: "San Francisco, CA",
          startDate: "2018-06",
          endDate: "2021-03",
          isCurrent: false,
          description:
            "Built customer-facing dashboards, GraphQL APIs, and CI pipelines on AWS.",
        },
      ];

  const educations: OnboardingEducationRow[] = hasAnyEducation(input.educations)
    ? input.educations
    : [
        {
          institution: "National University of Example",
          degree: "Bachelor of Science",
          fieldOfStudy: "Computer Science",
          startDate: "2014-08",
          endDate: "2018-05",
          isCurrent: false,
          gpa: "3.7",
          description: "Focus on distributed systems and HCI.",
        },
      ];

  const skills: OnboardingSkillRow[] = hasAnySkill(input.skills)
    ? input.skills
    : [
        { name: "TypeScript", category: "Language", years: "6", level: "Expert" },
        { name: "React", category: "Framework", years: "6", level: "Expert" },
        { name: "Node.js", category: "Runtime", years: "5", level: "Advanced" },
        {
          name: "PostgreSQL",
          category: "Database",
          years: "4",
          level: "Advanced",
        },
        {
          name: "Tailwind CSS",
          category: "Tool",
          years: "3",
          level: "Advanced",
        },
      ];

  const preferences: OnboardingPreferences = {
    desiredTitles:
      input.preferences.desiredTitles.trim() ||
      "Staff Engineer\nSenior Full-Stack Engineer\nEngineering Manager",
    seniority: input.preferences.seniority || "Senior",
    employmentTypes:
      input.preferences.employmentTypes.trim() || "Full-time, Contract",
    remotePreference: input.preferences.remotePreference || "hybrid",
    preferredLocations:
      input.preferences.preferredLocations.trim() ||
      "Singapore\nRemote APAC",
    salaryMin: input.preferences.salaryMin || "140000",
    salaryMax: input.preferences.salaryMax || "190000",
    currency: input.preferences.currency || "USD",
    companySizes:
      input.preferences.companySizes.trim() || "Series B, Series C, Enterprise",
    industries:
      input.preferences.industries.trim() ||
      "B2B SaaS, Developer tools, Fintech",
    equityInterest:
      input.preferences.equityInterest === true
        ? true
        : input.preferences.equityInterest === false
          ? false
          : true,
  };

  return {
    basics,
    experiences,
    educations,
    skills,
    preferences,
    resumeFile: input.resumeFile,
  };
}
