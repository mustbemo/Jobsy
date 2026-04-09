import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";

export type JobsyChatPanelProps = {
  embedded?: boolean;
  onRequestClose?: () => void;
};

/** Full profile save including account + encrypted vault. */
export type ProfileSaveBundle = {
  snapshot: OnboardingFormSnapshot;
  vaultPassword: string;
  editUsername: string;
  openRouterKey: string;
  newPassword: string;
  confirmPassword: string;
};
