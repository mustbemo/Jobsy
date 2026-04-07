import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { emptyOnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";

export type MainaVaultV1 = {
  v: 1;
  openRouterKey: string;
  onboardingComplete: boolean;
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
  const step = raw.candidateWizardStep ?? 0;
  const maxU = raw.candidateWizardMaxUnlocked ?? step;
  return {
    ...raw,
    candidateProfile,
    candidateWizardStep: step,
    candidateWizardMaxUnlocked: maxU,
  };
}
