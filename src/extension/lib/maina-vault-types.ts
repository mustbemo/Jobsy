import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { emptyOnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";

/** Wizard layout: v1 = 6 steps (resume embedded in Basics); v2 = 7 steps (Resume is step 0). */
export const ONBOARDING_FLOW_VERSION = 2 as const;
/** Last step index (0-based): Preferences — Review step removed. */
export const ONBOARDING_WIZARD_LAST_STEP_INDEX = 5;

export type MainaVaultV1 = {
  v: 1;
  openRouterKey: string;
  onboardingComplete: boolean;
  /** 2 = Resume as own step; omit/1 = legacy 6-step flow (migrated on read). */
  onboardingFlowVersion?: number;
  /** Legacy; kept in sync with candidate basics for prompts */
  headline?: string;
  /** Legacy; kept in sync with candidate basics.summary for prompts */
  resumeSnippet?: string;
  /** Full candidate form (extension onboarding wizard) */
  candidateProfile?: OnboardingFormSnapshot;
  candidateWizardStep?: number;
  candidateWizardMaxUnlocked?: number;
};

export function defaultVault(openRouterKey: string): MainaVaultV1 {
  const empty = emptyOnboardingFormSnapshot();
  return {
    v: 1,
    openRouterKey,
    onboardingComplete: false,
    onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
    headline: "",
    resumeSnippet: "",
    candidateProfile: empty,
    candidateWizardStep: 0,
    candidateWizardMaxUnlocked: 0,
  };
}

export function normalizeMainaVault(raw: MainaVaultV1): MainaVaultV1 {
  const empty = emptyOnboardingFormSnapshot();
  let candidateProfile = raw.candidateProfile ?? empty;
  const hasLegacy =
    !raw.candidateProfile &&
    ((raw.headline && raw.headline.trim()) || (raw.resumeSnippet && raw.resumeSnippet.trim()));
  if (hasLegacy) {
    candidateProfile = {
      ...empty,
      basics: {
        ...empty.basics,
        headline: raw.headline ?? "",
        summary: raw.resumeSnippet ?? "",
      },
    };
  }
  let step = raw.candidateWizardStep ?? 0;
  let maxU = raw.candidateWizardMaxUnlocked ?? step;
  const flowVer = raw.onboardingFlowVersion ?? 1;
  if (flowVer < ONBOARDING_FLOW_VERSION) {
    step = Math.min(step + 1, ONBOARDING_WIZARD_LAST_STEP_INDEX);
    maxU = Math.min(maxU + 1, ONBOARDING_WIZARD_LAST_STEP_INDEX);
  }
  return {
    ...raw,
    onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
    candidateProfile,
    candidateWizardStep: Math.min(Math.max(step, 0), ONBOARDING_WIZARD_LAST_STEP_INDEX),
    candidateWizardMaxUnlocked: Math.min(Math.max(maxU, 0), ONBOARDING_WIZARD_LAST_STEP_INDEX),
  };
}
