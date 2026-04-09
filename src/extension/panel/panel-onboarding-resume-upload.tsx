import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";

import type { OnboardingFormSnapshot, OnboardingResumeFile } from "../../lib/onboarding-dev-prefill";
import { mergeExtractedIntoOnboardingForm } from "../../lib/merge-onboarding-from-extraction";
import type { ExtractedResume } from "../../lib/resume-extraction-schema";
import {
  mainaApiDeleteResume,
  mainaApiExtractResume,
  mainaApiUploadResume,
} from "../lib/maina-api-client";

type Phase = "idle" | "uploading" | "extracting" | "finishing" | "choose_merge";

type PanelOnboardingResumeUploadProps = {
  sessionToken: string;
  buildSnapshot: () => OnboardingFormSnapshot;
  resumeFile?: OnboardingResumeFile;
  onPersistSnapshot: (snapshot: OnboardingFormSnapshot) => Promise<void>;
  onResumeFlowComplete: (snapshot: OnboardingFormSnapshot) => Promise<void>;
  disabled?: boolean;
  /** Onboarding always merges; profile can ask to merge vs keep fields when replacing or when data already exists. */
  mergePolicy?: "merge_always" | "prompt_if_existing";
  finishingSubtitle?: string;
};

function snapshotHasEditableContent(s: OnboardingFormSnapshot): boolean {
  if (s.basics.headline.trim() || s.basics.summary.trim().length > 20) return true;
  if (s.experiences.some((e) => e.company.trim() || e.title.trim())) return true;
  if (s.educations.some((e) => e.institution.trim())) return true;
  if (s.skills.some((x) => x.name.trim())) return true;
  if (s.preferences.desiredTitles.trim()) return true;
  return false;
}

function IconStepParse(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <path
        d="M28 8H14a4 4 0 0 0-4 4v24a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4V18L28 8z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M28 8v10h10" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M18 26h16M18 32h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function IconStepBasics(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <circle cx="24" cy="16" r="8" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="M12 40c0-6.6 5.4-12 12-12s12 5.4 12 12"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconStepWork(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <path
        d="M18 14h12v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v3z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect x="10" y="14" width="28" height="22" rx="3" stroke="currentColor" strokeWidth="2.2" />
      <path d="M18 26h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function IconStepEdu(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <path d="M8 18L24 10l16 8-16 8-16-8z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M12 21v12l12 6 12-6V21" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

function IconStepSkills(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <path
        d="M14 30l10-18 10 18H14z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="28" r="3" fill="currentColor" />
    </svg>
  );
}

function IconStepPrefs(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <path
        d="M28 10l2 6 6 1-6 4 2 7-6-4-6 4 2-7-6-4 6-1 2-6z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="34" r="4" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

const AI_STEPS = [
  {
    key: "parse",
    Icon: IconStepParse,
    present: "Extracting document structure…",
    past: "Extracted document structure",
  },
  {
    key: "basics",
    Icon: IconStepBasics,
    present: "Extracting profile & contact…",
    past: "Extracted profile & contact",
  },
  {
    key: "roles",
    Icon: IconStepWork,
    present: "Extracting work experience…",
    past: "Extracted work experience",
  },
  {
    key: "edu",
    Icon: IconStepEdu,
    present: "Extracting education…",
    past: "Extracted education",
  },
  {
    key: "skills",
    Icon: IconStepSkills,
    present: "Extracting skills…",
    past: "Extracted skills",
  },
  {
    key: "prefs",
    Icon: IconStepPrefs,
    present: "Extracting preferences…",
    past: "Extracted preferences",
  },
] as const;

type AiRowStatus = "pending" | "active" | "done";

function getAiRowStatus(
  index: number,
  extractStepIndex: number,
  extractComplete: boolean,
): AiRowStatus {
  if (extractComplete) return "done";
  if (index < extractStepIndex) return "done";
  if (index === extractStepIndex) return "active";
  return "pending";
}

function AiStepStatusIcon(props: { status: AiRowStatus }) {
  const { status } = props;
  if (status === "done") {
    return (
      <span className="maina-resume-upload__ai-status maina-resume-upload__ai-status--done" aria-hidden>
        <svg viewBox="0 0 20 20" fill="none" className="maina-resume-upload__ai-status-svg">
          <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
          <path
            d="M5.5 10.2l2.8 2.8L14.5 6.8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  if (status === "active") {
    return (
      <span className="maina-resume-upload__ai-status maina-resume-upload__ai-status--active" aria-hidden>
        <span className="maina-resume-upload__ai-spinner" />
      </span>
    );
  }
  return (
    <span className="maina-resume-upload__ai-status maina-resume-upload__ai-status--pending" aria-hidden>
      <svg viewBox="0 0 20 20" fill="none" className="maina-resume-upload__ai-status-svg">
        <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.5" />
      </svg>
    </span>
  );
}

function ResumeDocumentIcon() {
  return (
    <svg
      className="maina-resume-upload__file-svg"
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M68 8H32c-6.6 0-12 5.4-12 12v80c0 6.6 5.4 12 12 12h56c6.6 0 12-5.4 12-12V44L68 8z"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M68 8v36h36"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M40 64h40M40 80h40M40 96h24" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export function PanelOnboardingResumeUpload(props: PanelOnboardingResumeUploadProps) {
  const {
    sessionToken,
    buildSnapshot,
    resumeFile,
    onPersistSnapshot,
    onResumeFlowComplete,
    disabled,
    mergePolicy = "merge_always",
    finishingSubtitle = "Next: Basics",
  } = props;
  const inputId = useId();
  const replaceInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [extractStepIndex, setExtractStepIndex] = useState(0);
  const [extractComplete, setExtractComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileLabel, setFileLabel] = useState<string | null>(null);
  const [persisting, setPersisting] = useState(false);
  const [mergeChoice, setMergeChoice] = useState<{
    merged: OnboardingFormSnapshot;
    fileOnly: OnboardingFormSnapshot;
  } | null>(null);
  const uploadTimerRef = useRef<number | null>(null);
  const extractStepTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (uploadTimerRef.current != null) window.clearInterval(uploadTimerRef.current);
      if (extractStepTimerRef.current != null) window.clearInterval(extractStepTimerRef.current);
    };
  }, []);

  const stopUploadTimers = useCallback(() => {
    if (uploadTimerRef.current != null) {
      window.clearInterval(uploadTimerRef.current);
      uploadTimerRef.current = null;
    }
  }, []);

  const stopExtractStepTimer = useCallback(() => {
    if (extractStepTimerRef.current != null) {
      window.clearInterval(extractStepTimerRef.current);
      extractStepTimerRef.current = null;
    }
  }, []);

  const startUploadProgress = useCallback(() => {
    stopUploadTimers();
    setUploadProgress(0);
    uploadTimerRef.current = window.setInterval(() => {
      setUploadProgress((p) => {
        if (p >= 92) return p;
        return p + Math.max(2, Math.round((94 - p) * 0.07));
      });
    }, 200);
  }, [stopUploadTimers]);

  const busy =
    disabled ||
    phase === "uploading" ||
    phase === "extracting" ||
    phase === "finishing" ||
    phase === "choose_merge" ||
    persisting;

  const finishWithSnapshot = useCallback(
    async (withResume: OnboardingFormSnapshot) => {
      setPhase("finishing");
      setMergeChoice(null);
      try {
        await onResumeFlowComplete(withResume);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save progress.");
      } finally {
        setPhase("idle");
      }
    },
    [onResumeFlowComplete],
  );

  const runPipeline = useCallback(
    async (file: File) => {
      const snapshotBefore = buildSnapshot();
      const previousResumeKey = snapshotBefore.resumeFile?.key;
      setError(null);
      setExtractComplete(false);
      setMergeChoice(null);
      setPhase("uploading");
      setFileLabel(file.name);
      startUploadProgress();
      try {
        const up = await mainaApiUploadResume(sessionToken, file);
        setUploadProgress(100);
        stopUploadTimers();
        setPhase("extracting");
        setExtractStepIndex(0);
        extractStepTimerRef.current = window.setInterval(() => {
          setExtractStepIndex((i) => Math.min(i + 1, AI_STEPS.length - 1));
        }, 1800);

        const snapshot = buildSnapshot();
        const { extracted } = await mainaApiExtractResume(sessionToken, up.fileUrl, up.fileName);
        stopExtractStepTimer();
        setExtractComplete(true);
        setExtractStepIndex(AI_STEPS.length - 1);

        if (previousResumeKey && previousResumeKey !== up.key) {
          try {
            await mainaApiDeleteResume(sessionToken, previousResumeKey);
          } catch {
            /* replaced file is primary; old delete best-effort */
          }
        }

        const merged = mergeExtractedIntoOnboardingForm(snapshot, extracted as ExtractedResume);
        const withResume: OnboardingFormSnapshot = {
          ...merged,
          resumeFile: {
            fileUrl: up.fileUrl,
            fileName: up.fileName,
            key: up.key,
          },
        };

        const fileOnly: OnboardingFormSnapshot = {
          ...snapshotBefore,
          resumeFile: {
            fileUrl: up.fileUrl,
            fileName: up.fileName,
            key: up.key,
          },
        };

        const shouldPrompt =
          mergePolicy === "prompt_if_existing" &&
          (Boolean(previousResumeKey) || snapshotHasEditableContent(snapshotBefore));

        if (shouldPrompt) {
          setPhase("choose_merge");
          setMergeChoice({ merged: withResume, fileOnly });
          return;
        }

        await finishWithSnapshot(withResume);
      } catch (e) {
        stopExtractStepTimer();
        setError(e instanceof Error ? e.message : "Something went wrong.");
        setPhase("idle");
        stopUploadTimers();
        setUploadProgress(0);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (replaceInputRef.current) replaceInputRef.current.value = "";
      }
    },
    [
      sessionToken,
      buildSnapshot,
      finishWithSnapshot,
      mergePolicy,
      startUploadProgress,
      stopUploadTimers,
      stopExtractStepTimer,
    ],
  );

  const onPickFiles = useCallback(
    async (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      await runPipeline(file);
    },
    [runPipeline],
  );

  async function handleDeleteResume() {
    if (!resumeFile || persisting) return;
    setError(null);
    setPersisting(true);
    try {
      await mainaApiDeleteResume(sessionToken, resumeFile.key);
      const snap: OnboardingFormSnapshot = { ...buildSnapshot(), resumeFile: undefined };
      await onPersistSnapshot(snap);
      setFileLabel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove file.");
    } finally {
      setPersisting(false);
    }
  }

  const showOverlay =
    phase === "uploading" ||
    phase === "extracting" ||
    phase === "finishing" ||
    phase === "choose_merge";

  function aiRowLabel(step: (typeof AI_STEPS)[number], status: AiRowStatus) {
    if (status === "pending") return "Waiting…";
    if (status === "active") return step.present;
    return step.past;
  }

  return (
    <section className="maina-resume-upload" aria-busy={busy}>
      <div className="maina-resume-upload__surface">
        <div
          className={`maina-resume-upload__idle ${showOverlay ? "maina-resume-upload__idle--underlay" : ""}`}
          aria-hidden={showOverlay}
        >
            {resumeFile ? (
              <div className="maina-resume-upload__has-file">
                <div className="maina-resume-upload__has-file-icon" aria-hidden>
                  <ResumeDocumentIcon />
                </div>
                <p className="maina-resume-upload__file-name">{resumeFile.fileName}</p>
                <a
                  className="maina-resume-upload__file-link"
                  href={resumeFile.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open file
                </a>
                <div className="maina-resume-upload__has-file-actions">
                  <input
                    ref={replaceInputRef}
                    id={replaceInputId}
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    disabled={busy}
                    onChange={(e) => void onPickFiles(e.target.files)}
                  />
                  <label htmlFor={replaceInputId} className="maina-resume-upload__btn maina-resume-upload__btn--secondary">
                    Replace
                  </label>
                  <button
                    type="button"
                    className="maina-resume-upload__btn maina-resume-upload__btn--ghost"
                    disabled={busy}
                    onClick={() => void handleDeleteResume()}
                  >
                    {persisting ? "Removing…" : "Remove"}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="maina-resume-upload__icon-ring">
                  <ResumeDocumentIcon />
                </div>
                <p className="maina-resume-upload__tagline">Upload your resume.</p>
                <input
                  ref={fileInputRef}
                  id={inputId}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => void onPickFiles(e.target.files)}
                />
                <label
                  htmlFor={inputId}
                  className={`maina-resume-upload__cta ${busy ? "maina-resume-upload__cta--disabled" : ""}`}
                >
                  Choose file
                </label>
                {fileLabel ? <span className="maina-resume-upload__last">Last: {fileLabel}</span> : null}
              </>
            )}
        </div>

        {showOverlay ? (
          <div className="maina-resume-upload__overlay" aria-live="polite">
            {phase === "uploading" && (
              <div className="maina-resume-upload__overlay-inner maina-resume-upload__overlay-inner--upload">
                <p className="maina-resume-upload__overlay-kicker">Upload</p>
                <div
                  className="maina-resume-upload__overlay-bar-wrap"
                  style={{ "--maina-upload-pct": uploadProgress } as CSSProperties}
                >
                  <div className="maina-resume-upload__overlay-bar-meta">
                    <span>Progress</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div
                    className="maina-resume-upload__overlay-bar"
                    role="progressbar"
                    aria-valuenow={uploadProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="maina-resume-upload__overlay-bar-fill" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              </div>
            )}

            {phase === "extracting" && (
              <div className="maina-resume-upload__overlay-inner maina-resume-upload__overlay-inner--ai">
                <p className="maina-resume-upload__overlay-kicker">AI</p>
                <ul className="maina-resume-upload__ai-list" role="list">
                  {AI_STEPS.map((step, i) => {
                    const status = getAiRowStatus(i, extractStepIndex, extractComplete);
                    const Icon = step.Icon;
                    return (
                      <li
                        key={step.key}
                        className={`maina-resume-upload__ai-row maina-resume-upload__ai-row--${status}`}
                      >
                        <span className="maina-resume-upload__ai-row-icon" aria-hidden>
                          <Icon className="maina-resume-upload__ai-row-icon-svg" />
                        </span>
                        <p className="maina-resume-upload__ai-row-text">{aiRowLabel(step, status)}</p>
                        <AiStepStatusIcon status={status} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {phase === "finishing" && (
              <div className="maina-resume-upload__overlay-inner maina-resume-upload__overlay-inner--finish">
                <span className="maina-resume-upload__finish-spinner" aria-hidden />
                <p className="maina-resume-upload__overlay-finish-title">Saving your profile</p>
                <p className="maina-resume-upload__overlay-finish-sub">{finishingSubtitle}</p>
              </div>
            )}

            {phase === "choose_merge" && mergeChoice ? (
              <div className="maina-resume-upload__overlay-inner maina-resume-upload__overlay-inner--merge-pick">
                <p className="maina-resume-upload__overlay-kicker">Resume</p>
                <p className="maina-resume-upload__merge-pick-title">Apply extracted data?</p>
                <p className="maina-resume-upload__merge-pick-copy">
                  Update your profile fields from this file, or keep only the new file and leave your current fields
                  as they are.
                </p>
                <div className="maina-resume-upload__merge-pick-actions">
                  <button
                    type="button"
                    className="maina-resume-upload__btn maina-resume-upload__btn--primary"
                    onClick={() => void finishWithSnapshot(mergeChoice.merged)}
                  >
                    Use resume data
                  </button>
                  <button
                    type="button"
                    className="maina-resume-upload__btn maina-resume-upload__btn--secondary"
                    onClick={() => void finishWithSnapshot(mergeChoice.fileOnly)}
                  >
                    Keep my profile fields
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="maina-connect-error maina-resume-upload__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
