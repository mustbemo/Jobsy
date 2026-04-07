"use client";

import { useState, useTransition } from "react";

import {
  completeOnboarding,
  saveBasicsStep,
  saveEducationStep,
  saveExperienceStep,
  savePreferencesStep,
  saveSkillsStep,
} from "./actions";

const STEP_LABELS = [
  "Basics",
  "Experience",
  "Education",
  "Skills",
  "Preferences",
  "Review",
] as const;

type ExperienceRow = {
  company: string;
  title: string;
  employmentType: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
};

type EducationRow = {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  gpa: string;
  description: string;
};

type SkillRow = {
  name: string;
  category: string;
  years: string;
  level: string;
};

export type OnboardingWizardProps = {
  source?: "extension" | "web";
  serverStep: number;
  basics: {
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
  experiences: ExperienceRow[];
  educations: EducationRow[];
  skills: SkillRow[];
  preferences: {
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
};

function splitLines(s: string) {
  return s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function emptyExperience(): ExperienceRow {
  return {
    company: "",
    title: "",
    employmentType: "",
    location: "",
    startDate: "",
    endDate: "",
    isCurrent: false,
    description: "",
  };
}

function emptyEducation(): EducationRow {
  return {
    institution: "",
    degree: "",
    fieldOfStudy: "",
    startDate: "",
    endDate: "",
    isCurrent: false,
    gpa: "",
    description: "",
  };
}

function emptySkill(): SkillRow {
  return { name: "", category: "", years: "", level: "" };
}

export function OnboardingWizard({
  source,
  serverStep,
  basics: basicsInit,
  experiences: exInit,
  educations: edInit,
  skills: skInit,
  preferences: prefInit,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(() => Math.min(Math.max(serverStep, 0), 5));
  const [maxUnlocked, setMaxUnlocked] = useState(() =>
    Math.min(Math.max(serverStep, 0), 5),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [basics, setBasics] = useState(basicsInit);
  const [experiences, setExperiences] = useState<ExperienceRow[]>(
    exInit.length ? exInit : [emptyExperience()],
  );
  const [educations, setEducations] = useState<EducationRow[]>(
    edInit.length ? edInit : [emptyEducation()],
  );
  const [skills, setSkills] = useState<SkillRow[]>(
    skInit.length ? skInit : [emptySkill()],
  );
  const [prefs, setPrefs] = useState(prefInit);

  function goBack() {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  }

  function parseOptionalInt(s: string) {
    const t = s.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  }

  function runStepSave(nextStep: number, fn: () => Promise<{ ok: boolean; message?: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.message ?? "Something went wrong");
        return;
      }
      setMaxUnlocked((m) => Math.max(m, nextStep));
      setStep(nextStep);
    });
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-orange-100 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none ring-orange-200/40 focus:border-orange-400 focus:ring-2";

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-orange-900/55">
          Step {step + 1} of {STEP_LABELS.length}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          {STEP_LABELS[step]}
        </h1>
        <div className="flex flex-wrap gap-2">
          {STEP_LABELS.map((label, i) => {
            const unlocked = i <= maxUnlocked;
            const active = i === step;
            return (
              <button
                key={label}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  if (unlocked) {
                    setError(null);
                    setStep(i);
                  }
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-orange-500 text-white shadow-sm shadow-orange-500/25"
                    : unlocked
                      ? "bg-orange-100/90 text-orange-950 hover:bg-orange-200"
                      : "cursor-not-allowed bg-stone-100 text-stone-400"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </header>

      {error && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {error}
        </div>
      )}

      {step === 0 && (
        <section className="space-y-4">
          <label className="block text-sm font-medium text-stone-700">
            Professional headline
            <input
              className={inputClass}
              value={basics.headline}
              onChange={(e) => setBasics({ ...basics, headline: e.target.value })}
              placeholder="e.g. Senior full-stack engineer"
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Summary / bio
            <textarea
              className={`${inputClass} min-h-[120px]`}
              value={basics.summary}
              onChange={(e) => setBasics({ ...basics, summary: e.target.value })}
              placeholder="Short overview of your background"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-stone-700">
              Phone
              <input
                className={inputClass}
                value={basics.phone}
                onChange={(e) => setBasics({ ...basics, phone: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Work authorization
              <input
                className={inputClass}
                value={basics.workAuthorization}
                onChange={(e) =>
                  setBasics({ ...basics, workAuthorization: e.target.value })
                }
                placeholder="e.g. US citizen, H1-B"
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-stone-700">
            LinkedIn URL
            <input
              className={inputClass}
              value={basics.linkedinUrl}
              onChange={(e) => setBasics({ ...basics, linkedinUrl: e.target.value })}
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Portfolio / website
            <input
              className={inputClass}
              value={basics.portfolioUrl}
              onChange={(e) => setBasics({ ...basics, portfolioUrl: e.target.value })}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-stone-700">
              City
              <input
                className={inputClass}
                value={basics.city}
                onChange={(e) => setBasics({ ...basics, city: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Country
              <input
                className={inputClass}
                value={basics.country}
                onChange={(e) => setBasics({ ...basics, country: e.target.value })}
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={basics.willingToRelocate}
              onChange={(e) =>
                setBasics({ ...basics, willingToRelocate: e.target.checked })
              }
            />
            Open to relocating
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-stone-700">
              Years of experience
              <input
                className={inputClass}
                inputMode="numeric"
                value={basics.yearsExperience}
                onChange={(e) =>
                  setBasics({ ...basics, yearsExperience: e.target.value })
                }
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Notice period (weeks)
              <input
                className={inputClass}
                inputMode="numeric"
                value={basics.noticePeriodWeeks}
                onChange={(e) =>
                  setBasics({ ...basics, noticePeriodWeeks: e.target.value })
                }
              />
            </label>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="space-y-6">
          {experiences.map((row, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-xl border border-orange-100 bg-white/70 p-4 shadow-sm shadow-orange-100/40"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-stone-800">
                  Role {idx + 1}
                </p>
                {experiences.length > 1 && (
                  <button
                    type="button"
                    className="text-xs text-red-600 hover:underline"
                    onClick={() =>
                      setExperiences(experiences.filter((_, i) => i !== idx))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                  Company
                  <input
                    className={inputClass}
                    value={row.company}
                    onChange={(e) => {
                      const next = [...experiences];
                      next[idx] = { ...row, company: e.target.value };
                      setExperiences(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                  Title
                  <input
                    className={inputClass}
                    value={row.title}
                    onChange={(e) => {
                      const next = [...experiences];
                      next[idx] = { ...row, title: e.target.value };
                      setExperiences(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  Employment type
                  <input
                    className={inputClass}
                    value={row.employmentType}
                    onChange={(e) => {
                      const next = [...experiences];
                      next[idx] = { ...row, employmentType: e.target.value };
                      setExperiences(next);
                    }}
                    placeholder="Full-time, contract…"
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  Location
                  <input
                    className={inputClass}
                    value={row.location}
                    onChange={(e) => {
                      const next = [...experiences];
                      next[idx] = { ...row, location: e.target.value };
                      setExperiences(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  Start (e.g. 2021-03)
                  <input
                    className={inputClass}
                    value={row.startDate}
                    onChange={(e) => {
                      const next = [...experiences];
                      next[idx] = { ...row, startDate: e.target.value };
                      setExperiences(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  End
                  <input
                    className={inputClass}
                    disabled={row.isCurrent}
                    value={row.endDate}
                    onChange={(e) => {
                      const next = [...experiences];
                      next[idx] = { ...row, endDate: e.target.value };
                      setExperiences(next);
                    }}
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={row.isCurrent}
                  onChange={(e) => {
                    const next = [...experiences];
                    next[idx] = {
                      ...row,
                      isCurrent: e.target.checked,
                      endDate: e.target.checked ? "" : row.endDate,
                    };
                    setExperiences(next);
                  }}
                />
                I currently work here
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Description
                <textarea
                  className={`${inputClass} min-h-[80px]`}
                  value={row.description}
                  onChange={(e) => {
                    const next = [...experiences];
                    next[idx] = { ...row, description: e.target.value };
                    setExperiences(next);
                  }}
                />
              </label>
            </div>
          ))}
          <button
            type="button"
            className="text-sm font-medium text-orange-700 underline decoration-orange-200 underline-offset-2 hover:text-orange-800"
            onClick={() => setExperiences([...experiences, emptyExperience()])}
          >
            Add another role
          </button>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-6">
          {educations.map((row, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-xl border border-orange-100 bg-white/70 p-4 shadow-sm shadow-orange-100/40"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-stone-800">
                  School {idx + 1}
                </p>
                {educations.length > 1 && (
                  <button
                    type="button"
                    className="text-xs text-red-600 hover:underline"
                    onClick={() =>
                      setEducations(educations.filter((_, i) => i !== idx))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="block text-sm font-medium text-stone-700">
                Institution
                <input
                  className={inputClass}
                  value={row.institution}
                  onChange={(e) => {
                    const next = [...educations];
                    next[idx] = { ...row, institution: e.target.value };
                    setEducations(next);
                  }}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium text-stone-700">
                  Degree
                  <input
                    className={inputClass}
                    value={row.degree}
                    onChange={(e) => {
                      const next = [...educations];
                      next[idx] = { ...row, degree: e.target.value };
                      setEducations(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  Field of study
                  <input
                    className={inputClass}
                    value={row.fieldOfStudy}
                    onChange={(e) => {
                      const next = [...educations];
                      next[idx] = { ...row, fieldOfStudy: e.target.value };
                      setEducations(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  Start
                  <input
                    className={inputClass}
                    value={row.startDate}
                    onChange={(e) => {
                      const next = [...educations];
                      next[idx] = { ...row, startDate: e.target.value };
                      setEducations(next);
                    }}
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  End
                  <input
                    className={inputClass}
                    disabled={row.isCurrent}
                    value={row.endDate}
                    onChange={(e) => {
                      const next = [...educations];
                      next[idx] = { ...row, endDate: e.target.value };
                      setEducations(next);
                    }}
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={row.isCurrent}
                  onChange={(e) => {
                    const next = [...educations];
                    next[idx] = {
                      ...row,
                      isCurrent: e.target.checked,
                      endDate: e.target.checked ? "" : row.endDate,
                    };
                    setEducations(next);
                  }}
                />
                Currently enrolled
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium text-stone-700">
                  GPA (optional)
                  <input
                    className={inputClass}
                    value={row.gpa}
                    onChange={(e) => {
                      const next = [...educations];
                      next[idx] = { ...row, gpa: e.target.value };
                      setEducations(next);
                    }}
                  />
                </label>
              </div>
              <label className="block text-sm font-medium text-stone-700">
                Notes
                <textarea
                  className={`${inputClass} min-h-[60px]`}
                  value={row.description}
                  onChange={(e) => {
                    const next = [...educations];
                    next[idx] = { ...row, description: e.target.value };
                    setEducations(next);
                  }}
                />
              </label>
            </div>
          ))}
          <button
            type="button"
            className="text-sm font-medium text-orange-700 underline decoration-orange-200 underline-offset-2 hover:text-orange-800"
            onClick={() => setEducations([...educations, emptyEducation()])}
          >
            Add education
          </button>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4">
          {skills.map((row, idx) => (
            <div
              key={idx}
              className="grid gap-3 rounded-xl border border-orange-100 bg-white/70 p-4 shadow-sm shadow-orange-100/40 sm:grid-cols-2"
            >
              <div className="flex items-center justify-between sm:col-span-2">
                <p className="text-sm font-medium text-stone-800">
                  Skill {idx + 1}
                </p>
                {skills.length > 1 && (
                  <button
                    type="button"
                    className="text-xs text-red-600 hover:underline"
                    onClick={() => setSkills(skills.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                Name
                <input
                  className={inputClass}
                  value={row.name}
                  onChange={(e) => {
                    const next = [...skills];
                    next[idx] = { ...row, name: e.target.value };
                    setSkills(next);
                  }}
                  placeholder="TypeScript, Kubernetes…"
                />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Category
                <input
                  className={inputClass}
                  value={row.category}
                  onChange={(e) => {
                    const next = [...skills];
                    next[idx] = { ...row, category: e.target.value };
                    setSkills(next);
                  }}
                  placeholder="Language, tool…"
                />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Years
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={row.years}
                  onChange={(e) => {
                    const next = [...skills];
                    next[idx] = { ...row, years: e.target.value };
                    setSkills(next);
                  }}
                />
              </label>
              <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                Level
                <input
                  className={inputClass}
                  value={row.level}
                  onChange={(e) => {
                    const next = [...skills];
                    next[idx] = { ...row, level: e.target.value };
                    setSkills(next);
                  }}
                  placeholder="Expert, working knowledge…"
                />
              </label>
            </div>
          ))}
          <button
            type="button"
            className="text-sm font-medium text-orange-700 underline decoration-orange-200 underline-offset-2 hover:text-orange-800"
            onClick={() => setSkills([...skills, emptySkill()])}
          >
            Add skill
          </button>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-4">
          <label className="block text-sm font-medium text-stone-700">
            Desired titles (one per line or comma-separated)
            <textarea
              className={`${inputClass} min-h-[80px]`}
              value={prefs.desiredTitles}
              onChange={(e) =>
                setPrefs({ ...prefs, desiredTitles: e.target.value })
              }
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Seniority
            <input
              className={inputClass}
              value={prefs.seniority}
              onChange={(e) => setPrefs({ ...prefs, seniority: e.target.value })}
              placeholder="Senior, Staff, Lead…"
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Employment types (comma-separated)
            <input
              className={inputClass}
              value={prefs.employmentTypes}
              onChange={(e) =>
                setPrefs({ ...prefs, employmentTypes: e.target.value })
              }
              placeholder="Full-time, Contract"
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Remote preference
            <select
              className={inputClass}
              value={prefs.remotePreference}
              onChange={(e) =>
                setPrefs({ ...prefs, remotePreference: e.target.value })
              }
            >
              <option value="">Select…</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
              <option value="flexible">Flexible</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Preferred locations (one per line or comma-separated)
            <textarea
              className={`${inputClass} min-h-[72px]`}
              value={prefs.preferredLocations}
              onChange={(e) =>
                setPrefs({ ...prefs, preferredLocations: e.target.value })
              }
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-medium text-stone-700">
              Salary min (annual)
              <input
                className={inputClass}
                inputMode="numeric"
                value={prefs.salaryMin}
                onChange={(e) =>
                  setPrefs({ ...prefs, salaryMin: e.target.value })
                }
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Salary max
              <input
                className={inputClass}
                inputMode="numeric"
                value={prefs.salaryMax}
                onChange={(e) =>
                  setPrefs({ ...prefs, salaryMax: e.target.value })
                }
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Currency
              <input
                className={inputClass}
                value={prefs.currency}
                onChange={(e) =>
                  setPrefs({ ...prefs, currency: e.target.value })
                }
                placeholder="USD"
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-stone-700">
            Company sizes (comma-separated)
            <input
              className={inputClass}
              value={prefs.companySizes}
              onChange={(e) =>
                setPrefs({ ...prefs, companySizes: e.target.value })
              }
              placeholder="Seed, Series B, Enterprise…"
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Industries (comma-separated)
            <input
              className={inputClass}
              value={prefs.industries}
              onChange={(e) =>
                setPrefs({ ...prefs, industries: e.target.value })
              }
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={prefs.equityInterest}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  equityInterest: e.target.checked,
                })
              }
            />
            Interested in equity compensation
          </label>
        </section>
      )}

      {step === 5 && (
        <section className="space-y-4 rounded-xl border border-orange-100 bg-[#FFF8F0]/90 p-6 text-sm text-stone-800 shadow-sm shadow-orange-100/30">
          <h2 className="text-base font-semibold">Summary</h2>
          <p>
            <span className="font-medium">Headline:</span>{" "}
            {basics.headline || "—"}
          </p>
          <p>
            <span className="font-medium">Location:</span>{" "}
            {[basics.city, basics.country].filter(Boolean).join(", ") || "—"}
          </p>
          <p>
            <span className="font-medium">Experience entries:</span>{" "}
            {experiences.filter((e) => e.company.trim() && e.title.trim()).length}
          </p>
          <p>
            <span className="font-medium">Education entries:</span>{" "}
            {educations.filter((e) => e.institution.trim()).length}
          </p>
          <p>
            <span className="font-medium">Skills:</span>{" "}
            {skills.filter((s) => s.name.trim()).length}
          </p>
          <p>
            <span className="font-medium">Target roles:</span>{" "}
            {splitLines(prefs.desiredTitles).join(", ") || "—"}
          </p>
          <p>
            <span className="font-medium">Remote:</span>{" "}
            {prefs.remotePreference || "—"}
          </p>
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-orange-100 pt-6">
        <button
          type="button"
          className="rounded-lg px-4 py-2 text-sm font-medium text-stone-600 hover:bg-orange-50 disabled:opacity-40"
          disabled={step === 0 || pending}
          onClick={goBack}
        >
          Back
        </button>
        <div className="flex gap-2">
          {step < 5 && (
            <button
              type="button"
              className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-orange-500/30 hover:bg-orange-600 disabled:opacity-60"
              disabled={pending}
              onClick={() => {
                if (step === 0) {
                  runStepSave(1, async () => {
                    const res = await saveBasicsStep({
                      headline: basics.headline,
                      summary: basics.summary,
                      phone: basics.phone,
                      linkedinUrl: basics.linkedinUrl || undefined,
                      portfolioUrl: basics.portfolioUrl || undefined,
                      city: basics.city,
                      country: basics.country,
                      willingToRelocate: basics.willingToRelocate,
                      yearsExperience: parseOptionalInt(basics.yearsExperience),
                      noticePeriodWeeks: parseOptionalInt(basics.noticePeriodWeeks),
                      workAuthorization: basics.workAuthorization,
                    });
                    if (!res.ok) {
                      return {
                        ok: false,
                        message: res.message ?? "Could not save basics",
                      };
                    }
                    return { ok: true };
                  });
                  return;
                }
                if (step === 1) {
                  const items = experiences
                    .filter((e) => e.company.trim() && e.title.trim())
                    .map((e) => ({
                      company: e.company.trim(),
                      title: e.title.trim(),
                      employmentType: e.employmentType,
                      location: e.location,
                      startDate: e.startDate,
                      endDate: e.endDate,
                      isCurrent: e.isCurrent,
                      description: e.description,
                    }));
                  runStepSave(2, async () => {
                    const res = await saveExperienceStep({ items });
                    if (!res.ok) {
                      return {
                        ok: false,
                        message: res.message ?? "Could not save experience",
                      };
                    }
                    return { ok: true };
                  });
                  return;
                }
                if (step === 2) {
                  const items = educations
                    .filter((e) => e.institution.trim())
                    .map((e) => ({
                      institution: e.institution.trim(),
                      degree: e.degree,
                      fieldOfStudy: e.fieldOfStudy,
                      startDate: e.startDate,
                      endDate: e.endDate,
                      isCurrent: e.isCurrent,
                      gpa: e.gpa,
                      description: e.description,
                    }));
                  runStepSave(3, async () => {
                    const res = await saveEducationStep({ items });
                    if (!res.ok) {
                      return {
                        ok: false,
                        message: res.message ?? "Could not save education",
                      };
                    }
                    return { ok: true };
                  });
                  return;
                }
                if (step === 3) {
                  const items = skills
                    .filter((s) => s.name.trim())
                    .map((s) => ({
                      name: s.name.trim(),
                      category: s.category,
                      years: parseOptionalInt(s.years),
                      level: s.level,
                    }));
                  runStepSave(4, async () => {
                    const res = await saveSkillsStep({ items });
                    if (!res.ok) {
                      return {
                        ok: false,
                        message: res.message ?? "Could not save skills",
                      };
                    }
                    return { ok: true };
                  });
                  return;
                }
                if (step === 4) {
                  runStepSave(5, async () => {
                    const res = await savePreferencesStep({
                      desiredTitles: splitLines(prefs.desiredTitles),
                      seniority: prefs.seniority,
                      employmentTypes: splitLines(prefs.employmentTypes),
                      remotePreference: prefs.remotePreference,
                      preferredLocations: splitLines(prefs.preferredLocations),
                      salaryMin: parseOptionalInt(prefs.salaryMin),
                      salaryMax: parseOptionalInt(prefs.salaryMax),
                      currency: prefs.currency || "USD",
                      companySizes: splitLines(prefs.companySizes),
                      industries: splitLines(prefs.industries),
                      equityInterest: prefs.equityInterest,
                    });
                    if (!res.ok) {
                      return {
                        ok: false,
                        message: res.message ?? "Could not save preferences",
                      };
                    }
                    return { ok: true };
                  });
                }
              }}
            >
              {pending ? "Saving…" : "Save & continue"}
            </button>
          )}
          {step === 5 && (
            <button
              type="button"
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-orange-600/30 hover:bg-orange-700 disabled:opacity-60"
              disabled={pending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  await completeOnboarding(source);
                });
              }}
            >
              {pending ? "Finishing…" : "Finish onboarding"}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
