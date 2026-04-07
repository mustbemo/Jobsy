import { useMemo, useState, useTransition } from "react";

import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { applyOnboardingDevPrefill } from "../../lib/onboarding-dev-prefill";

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

export type PanelOnboardingWizardProps = {
  initialSnapshot: OnboardingFormSnapshot;
  initialStep: number;
  initialMaxUnlocked: number;
  formError: string;
  onSignOut: () => void;
  onPersist: (args: {
    nextStep: number;
    maxUnlocked: number;
    snapshot: OnboardingFormSnapshot;
  }) => Promise<void>;
  onComplete: (snapshot: OnboardingFormSnapshot) => Promise<void>;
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

function buildSnapshot(
  basics: PanelOnboardingWizardProps["initialSnapshot"]["basics"],
  experiences: ExperienceRow[],
  educations: EducationRow[],
  skills: SkillRow[],
  prefs: PanelOnboardingWizardProps["initialSnapshot"]["preferences"],
): OnboardingFormSnapshot {
  return { basics, experiences, educations, skills, preferences: prefs };
}

export function PanelOnboardingWizard({
  initialSnapshot,
  initialStep,
  initialMaxUnlocked,
  formError,
  onSignOut,
  onPersist,
  onComplete,
}: PanelOnboardingWizardProps) {
  const merged = useMemo(() => {
    const raw = structuredClone(initialSnapshot);
    if (typeof __MAINA_ONBOARDING_DEV_PREFILL__ !== "undefined" && __MAINA_ONBOARDING_DEV_PREFILL__) {
      return applyOnboardingDevPrefill(raw, { force: true });
    }
    return raw;
  }, [initialSnapshot]);

  const [step, setStep] = useState(() => Math.min(Math.max(initialStep, 0), 5));
  const [maxUnlocked, setMaxUnlocked] = useState(() =>
    Math.min(Math.max(initialMaxUnlocked, 0), 5),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [basics, setBasics] = useState(merged.basics);
  const [experiences, setExperiences] = useState<ExperienceRow[]>(
    merged.experiences.length ? merged.experiences : [emptyExperience()],
  );
  const [educations, setEducations] = useState<EducationRow[]>(
    merged.educations.length ? merged.educations : [emptyEducation()],
  );
  const [skills, setSkills] = useState<SkillRow[]>(
    merged.skills.length ? merged.skills : [emptySkill()],
  );
  const [prefs, setPrefs] = useState(merged.preferences);

  function goBack() {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  }

  function runStepSave(nextStep: number) {
    setError(null);
    const snapshot = buildSnapshot(basics, experiences, educations, skills, prefs);
    const newMax = Math.max(maxUnlocked, nextStep);
    startTransition(async () => {
      try {
        await onPersist({ nextStep, maxUnlocked: newMax, snapshot });
        setMaxUnlocked(newMax);
        setStep(nextStep);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Save failed");
      }
    });
  }

  const inputClass = "maina-connect-input";

  const displayError = error || formError;

  return (
    <div className="maina-onboarding-shell">
      <div className="maina-onboarding-scroll">
      <header className="maina-onboarding-header">
        <div className="maina-onboarding-header-row">
          <p className="maina-connect-kicker">
            Step {step + 1} of {STEP_LABELS.length}
          </p>
          <button type="button" className="maina-onboarding-signout" onClick={onSignOut}>
            Log out
          </button>
        </div>
        <h2 className="maina-connect-title">{STEP_LABELS[step]}</h2>
        <div className="maina-onboarding-steps">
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
                className={
                  active
                    ? "maina-onboarding-pill maina-onboarding-pill--active"
                    : unlocked
                      ? "maina-onboarding-pill maina-onboarding-pill--done"
                      : "maina-onboarding-pill maina-onboarding-pill--locked"
                }
              >
                {label}
              </button>
            );
          })}
        </div>
      </header>

      {displayError ? (
        <p className="maina-connect-error" role="alert">
          {displayError}
        </p>
      ) : null}

      {step === 0 && (
        <section className="maina-onboarding-section">
          <label className="maina-connect-label">
            Professional headline
            <input
              className={inputClass}
              value={basics.headline}
              onChange={(e) => setBasics({ ...basics, headline: e.target.value })}
              placeholder="e.g. Senior full-stack engineer"
            />
          </label>
          <label className="maina-connect-label">
            Summary / bio
            <textarea
              className={`${inputClass} maina-connect-textarea maina-onboarding-textarea-tall`}
              value={basics.summary}
              onChange={(e) => setBasics({ ...basics, summary: e.target.value })}
              placeholder="Short overview of your background"
            />
          </label>
          <div className="maina-connect-grid2">
            <label className="maina-connect-label">
              Phone
              <input
                className={inputClass}
                value={basics.phone}
                onChange={(e) => setBasics({ ...basics, phone: e.target.value })}
              />
            </label>
            <label className="maina-connect-label">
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
          <label className="maina-connect-label">
            LinkedIn URL
            <input
              className={inputClass}
              value={basics.linkedinUrl}
              onChange={(e) => setBasics({ ...basics, linkedinUrl: e.target.value })}
            />
          </label>
          <label className="maina-connect-label">
            Portfolio / website
            <input
              className={inputClass}
              value={basics.portfolioUrl}
              onChange={(e) => setBasics({ ...basics, portfolioUrl: e.target.value })}
            />
          </label>
          <div className="maina-connect-grid2">
            <label className="maina-connect-label">
              City
              <input
                className={inputClass}
                value={basics.city}
                onChange={(e) => setBasics({ ...basics, city: e.target.value })}
              />
            </label>
            <label className="maina-connect-label">
              Country
              <input
                className={inputClass}
                value={basics.country}
                onChange={(e) => setBasics({ ...basics, country: e.target.value })}
              />
            </label>
          </div>
          <label className="maina-onboarding-check">
            <input
              type="checkbox"
              checked={basics.willingToRelocate}
              onChange={(e) =>
                setBasics({ ...basics, willingToRelocate: e.target.checked })
              }
            />
            Open to relocating
          </label>
          <div className="maina-connect-grid2">
            <label className="maina-connect-label">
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
            <label className="maina-connect-label">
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
        <section className="maina-onboarding-section maina-onboarding-section--loose">
          {experiences.map((row, idx) => (
            <div
              key={idx}
              className="maina-onboarding-card"
            >
              <div className="maina-onboarding-card-head">
                <p className="maina-onboarding-card-title">
                  Role {idx + 1}
                </p>
                {experiences.length > 1 && (
                  <button
                    type="button"
                    className="maina-onboarding-remove"
                    onClick={() =>
                      setExperiences(experiences.filter((_, i) => i !== idx))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="maina-connect-grid2">
                <label className="maina-connect-label maina-connect-label--full">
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
                <label className="maina-connect-label maina-connect-label--full">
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
                <label className="maina-connect-label">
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
                <label className="maina-connect-label">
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
                <label className="maina-connect-label">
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
                <label className="maina-connect-label">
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
              <label className="maina-onboarding-check">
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
              <label className="maina-connect-label">
                Description
                <textarea
                  className={`${inputClass} maina-connect-textarea`}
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
            className="maina-onboarding-add"
            onClick={() => setExperiences([...experiences, emptyExperience()])}
          >
            Add another role
          </button>
        </section>
      )}

      {step === 2 && (
        <section className="maina-onboarding-section maina-onboarding-section--loose">
          {educations.map((row, idx) => (
            <div
              key={idx}
              className="maina-onboarding-card"
            >
              <div className="maina-onboarding-card-head">
                <p className="maina-onboarding-card-title">
                  School {idx + 1}
                </p>
                {educations.length > 1 && (
                  <button
                    type="button"
                    className="maina-onboarding-remove"
                    onClick={() =>
                      setEducations(educations.filter((_, i) => i !== idx))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="maina-connect-label">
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
              <div className="maina-connect-grid2">
                <label className="maina-connect-label">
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
                <label className="maina-connect-label">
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
                <label className="maina-connect-label">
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
                <label className="maina-connect-label">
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
              <label className="maina-onboarding-check">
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
              <div className="maina-connect-grid2">
                <label className="maina-connect-label">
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
              <label className="maina-connect-label">
                Notes
                <textarea
                  className={`${inputClass} maina-connect-textarea`}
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
            className="maina-onboarding-add"
            onClick={() => setEducations([...educations, emptyEducation()])}
          >
            Add education
          </button>
        </section>
      )}

      {step === 3 && (
        <section className="maina-onboarding-section">
          {skills.map((row, idx) => (
            <div
              key={idx}
              className="maina-onboarding-card maina-connect-grid2"
            >
              <div className="maina-onboarding-card-head">
                <p className="maina-onboarding-card-title">
                  Skill {idx + 1}
                </p>
                {skills.length > 1 && (
                  <button
                    type="button"
                    className="maina-onboarding-remove"
                    onClick={() => setSkills(skills.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="maina-connect-label maina-connect-label--full">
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
              <label className="maina-connect-label">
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
              <label className="maina-connect-label">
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
              <label className="maina-connect-label maina-connect-label--full">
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
            className="maina-onboarding-add"
            onClick={() => setSkills([...skills, emptySkill()])}
          >
            Add skill
          </button>
        </section>
      )}

      {step === 4 && (
        <section className="maina-onboarding-section">
          <label className="maina-connect-label">
            Desired titles (one per line or comma-separated)
            <textarea
              className={`${inputClass} maina-connect-textarea`}
              value={prefs.desiredTitles}
              onChange={(e) =>
                setPrefs({ ...prefs, desiredTitles: e.target.value })
              }
            />
          </label>
          <label className="maina-connect-label">
            Seniority
            <input
              className={inputClass}
              value={prefs.seniority}
              onChange={(e) => setPrefs({ ...prefs, seniority: e.target.value })}
              placeholder="Senior, Staff, Lead…"
            />
          </label>
          <label className="maina-connect-label">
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
          <label className="maina-connect-label">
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
          <label className="maina-connect-label">
            Preferred locations (one per line or comma-separated)
            <textarea
              className={`${inputClass} maina-connect-textarea`}
              value={prefs.preferredLocations}
              onChange={(e) =>
                setPrefs({ ...prefs, preferredLocations: e.target.value })
              }
            />
          </label>
          <div className="maina-onboarding-grid3">
            <label className="maina-connect-label">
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
            <label className="maina-connect-label">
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
            <label className="maina-connect-label">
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
          <label className="maina-connect-label">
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
          <label className="maina-connect-label">
            Industries (comma-separated)
            <input
              className={inputClass}
              value={prefs.industries}
              onChange={(e) =>
                setPrefs({ ...prefs, industries: e.target.value })
              }
            />
          </label>
          <label className="maina-onboarding-check">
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
        <section className="maina-onboarding-review">
          <h2 className="maina-onboarding-review-title">Summary</h2>
          <p>
            <span className="maina-onboarding-review-label">Headline:</span>{" "}
            {basics.headline || "—"}
          </p>
          <p>
            <span className="maina-onboarding-review-label">Location:</span>{" "}
            {[basics.city, basics.country].filter(Boolean).join(", ") || "—"}
          </p>
          <p>
            <span className="maina-onboarding-review-label">Experience entries:</span>{" "}
            {experiences.filter((e) => e.company.trim() && e.title.trim()).length}
          </p>
          <p>
            <span className="maina-onboarding-review-label">Education entries:</span>{" "}
            {educations.filter((e) => e.institution.trim()).length}
          </p>
          <p>
            <span className="maina-onboarding-review-label">Skills:</span>{" "}
            {skills.filter((s) => s.name.trim()).length}
          </p>
          <p>
            <span className="maina-onboarding-review-label">Target roles:</span>{" "}
            {splitLines(prefs.desiredTitles).join(", ") || "—"}
          </p>
          <p>
            <span className="maina-onboarding-review-label">Remote:</span>{" "}
            {prefs.remotePreference || "—"}
          </p>
        </section>
      )}

      </div>
      <footer className="maina-onboarding-footer">
        <button
          type="button"
          className="maina-onboarding-back"
          disabled={step === 0 || pending}
          onClick={goBack}
        >
          Back
        </button>
        <div className="maina-onboarding-footer-actions">
          {step < 5 && (
            <button
              type="button"
              className="maina-connect-primary"
              disabled={pending}
              onClick={() => {
                if (step === 0) {
                  runStepSave(1);
                  return;
                }
                if (step === 1) {
                  runStepSave(2);
                  return;
                }
                if (step === 2) {
                  runStepSave(3);
                  return;
                }
                if (step === 3) {
                  runStepSave(4);
                  return;
                }
                if (step === 4) {
                  runStepSave(5);
                }
              }}
            >
              {pending ? "Saving…" : "Save & continue"}
            </button>
          )}
          {step === 5 && (
            <button
              type="button"
              className="maina-connect-primary"
              disabled={pending}
              onClick={() => {
                setError(null);
                const snapshot = buildSnapshot(basics, experiences, educations, skills, prefs);
                startTransition(async () => {
                  try {
                    await onComplete(snapshot);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Could not finish");
                  }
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
