import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { loadOnboardingState } from "@/lib/candidate-profile";
import { auth } from "@/lib/auth";
import { applyOnboardingDevPrefill } from "@/lib/onboarding-dev-prefill";

import { OnboardingUserMenu } from "./onboarding-user-menu";
import { OnboardingWizard } from "./onboarding-wizard";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const data = await loadOnboardingState(session.user.id);
  const sp = await searchParams;
  const source = sp.source === "extension" ? "extension" : "web";
  if (data.profile.onboardingCompletedAt) {
    redirect(source === "extension" ? "/api/extension/auth-done" : "/");
  }

  const serverStep = Math.min(Math.max(data.profile.onboardingStep, 0), 5);

  const basics = {
    headline: data.profile.headline ?? "",
    summary: data.profile.summary ?? "",
    phone: data.profile.phone ?? "",
    linkedinUrl: data.profile.linkedinUrl ?? "",
    portfolioUrl: data.profile.portfolioUrl ?? "",
    city: data.profile.city ?? "",
    country: data.profile.country ?? "",
    willingToRelocate: data.profile.willingToRelocate,
    yearsExperience:
      data.profile.yearsExperience != null
        ? String(data.profile.yearsExperience)
        : "",
    noticePeriodWeeks:
      data.profile.noticePeriodWeeks != null
        ? String(data.profile.noticePeriodWeeks)
        : "",
    workAuthorization: data.profile.workAuthorization ?? "",
  };

  const experiences = data.experiences.map((e) => ({
    company: e.company,
    title: e.title,
    employmentType: e.employmentType ?? "",
    location: e.location ?? "",
    startDate: e.startDate ?? "",
    endDate: e.endDate ?? "",
    isCurrent: e.isCurrent,
    description: e.description ?? "",
  }));

  const educations = data.educations.map((e) => ({
    institution: e.institution,
    degree: e.degree ?? "",
    fieldOfStudy: e.fieldOfStudy ?? "",
    startDate: e.startDate ?? "",
    endDate: e.endDate ?? "",
    isCurrent: e.isCurrent,
    gpa: e.gpa ?? "",
    description: e.description ?? "",
  }));

  const skills = data.skills.map((s) => ({
    name: s.name,
    category: s.category ?? "",
    years: s.years != null ? String(s.years) : "",
    level: s.level ?? "",
  }));

  const preferences = {
    desiredTitles: data.preferences.desiredTitles.join("\n"),
    seniority: data.preferences.seniority ?? "",
    employmentTypes: data.preferences.employmentTypes.join(", "),
    remotePreference: data.preferences.remotePreference ?? "",
    preferredLocations: data.preferences.preferredLocations.join("\n"),
    salaryMin:
      data.preferences.salaryMin != null
        ? String(data.preferences.salaryMin)
        : "",
    salaryMax:
      data.preferences.salaryMax != null
        ? String(data.preferences.salaryMax)
        : "",
    currency: data.preferences.currency ?? "USD",
    companySizes: data.preferences.companySizes.join(", "),
    industries: data.preferences.industries.join(", "),
    equityInterest: data.preferences.equityInterest === true,
  };

  const filled = applyOnboardingDevPrefill({
    basics,
    experiences,
    educations,
    skills,
    preferences,
  });

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FFF8F0] via-white to-orange-50/50">
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <div className="flex justify-end">
          <OnboardingUserMenu
            image={session.user.image ?? null}
            userName={session.user.name}
          />
        </div>
      </div>
      <div className="px-4 pb-12 pt-4">
        <OnboardingWizard
          serverStep={serverStep}
          basics={filled.basics}
          educations={filled.educations}
          experiences={filled.experiences}
          preferences={filled.preferences}
          skills={filled.skills}
          source={source}
        />
      </div>
    </div>
  );
}
