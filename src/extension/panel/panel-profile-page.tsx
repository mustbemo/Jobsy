import { useEffect, useState } from "react";

import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { emptyOnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { mainaApiGetVault } from "../lib/maina-api-client";
import {
  clearVaultPasswordSession,
  loadVaultPasswordForSession,
  saveVaultPasswordSession,
} from "../lib/maina-user-storage";
import { normalizeMainaVault, ONBOARDING_WIZARD_LAST_STEP_INDEX } from "../lib/maina-vault-types";
import { decryptVault } from "../lib/vault-crypto";
import { PanelOnboardingWizard } from "./panel-onboarding-wizard";
import type { ProfileSaveBundle } from "./panel-types";

type PanelProfilePageProps = {
  sessionToken: string;
  username: string;
  onBack: () => void;
  onSignOut: () => void;
  persistCandidateProfile: (
    snapshot: OnboardingFormSnapshot,
    password: string,
    openRouterKeyOverride?: string | null,
  ) => Promise<void>;
  saveProfileBundle: (bundle: ProfileSaveBundle) => Promise<void>;
  /** Called after unlock so the main panel can load resume/snippet for copilots from the vault. */
  onVaultSessionUnlocked?: () => void | Promise<void>;
};

type LoadPhase = "loading" | "unlock" | "ready";

export function PanelProfilePage(props: PanelProfilePageProps) {
  const {
    sessionToken,
    username,
    onBack,
    onSignOut,
    persistCandidateProfile,
    saveProfileBundle,
    onVaultSessionUnlocked,
  } = props;
  const [phase, setPhase] = useState<LoadPhase>("loading");
  const [snapshot, setSnapshot] = useState<OnboardingFormSnapshot | null>(null);
  const [vaultPwd, setVaultPwd] = useState("");
  const [openRouterFromVault, setOpenRouterFromVault] = useState("");
  const [unlockPwd, setUnlockPwd] = useState("");
  const [unlockErr, setUnlockErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setUnlockErr("");
      try {
        const sessionPwd = await loadVaultPasswordForSession(username);
        const { encryptedPayload } = await mainaApiGetVault(sessionToken);
        if (cancelled) return;

        if (!encryptedPayload) {
          setSnapshot(emptyOnboardingFormSnapshot());
          setOpenRouterFromVault("");
          setVaultPwd(sessionPwd ?? "");
          setPhase("ready");
          return;
        }

        if (sessionPwd) {
          try {
            const raw = await decryptVault(sessionPwd, username, encryptedPayload);
            const vault = normalizeMainaVault(raw);
            if (cancelled) return;
            setSnapshot(vault.candidateProfile ?? emptyOnboardingFormSnapshot());
            setOpenRouterFromVault(vault.openRouterKey ?? "");
            setVaultPwd(sessionPwd);
            setPhase("ready");
            return;
          } catch {
            await clearVaultPasswordSession();
          }
        }

        if (cancelled) return;
        setPhase("unlock");
      } catch {
        if (cancelled) return;
        setUnlockErr("Could not reach the server. Check your connection and try again.");
        setPhase("unlock");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, username]);

  async function handleUnlock() {
    setUnlockErr("");
    const pwd = unlockPwd.trim();
    if (!pwd) {
      setUnlockErr("Enter the password you use to log in to Maina.");
      return;
    }
    try {
      const { encryptedPayload } = await mainaApiGetVault(sessionToken);
      if (!encryptedPayload) {
        setUnlockErr("No saved profile found on the server.");
        return;
      }
      const raw = await decryptVault(pwd, username, encryptedPayload);
      const vault = normalizeMainaVault(raw);
      await saveVaultPasswordSession(username, pwd);
      setSnapshot(vault.candidateProfile ?? emptyOnboardingFormSnapshot());
      setOpenRouterFromVault(vault.openRouterKey ?? "");
      setVaultPwd(pwd);
      setUnlockPwd("");
      setPhase("ready");
      await onVaultSessionUnlocked?.();
    } catch {
      setUnlockErr("Wrong password, or your saved data could not be decrypted.");
    }
  }

  if (phase === "loading") {
    return (
      <div className="maina-profile-unlock maina-profile-unlock--loading">
        <div className="maina-connect-spinner" aria-hidden />
        <p className="maina-connect-title">Loading profile…</p>
      </div>
    );
  }

  if (phase === "unlock") {
    return (
      <div className="maina-profile-unlock">
        <p className="maina-connect-kicker">Encrypted backup</p>
        <h2 className="maina-connect-title">Unlock your profile</h2>
        <p className="maina-profile-unlock-lead">
          Your resume and profile are stored encrypted in your account. After reloading the extension, enter the
          same password you use to log in so we can load them in this browser session.
        </p>
        {unlockErr ? <p className="maina-connect-error">{unlockErr}</p> : null}
        <label className="maina-connect-label">
          <span>Account password</span>
          <input
            type="password"
            className="maina-connect-input"
            value={unlockPwd}
            onChange={(e) => {
              setUnlockPwd(e.target.value);
              if (unlockErr) setUnlockErr("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleUnlock();
            }}
            autoComplete="current-password"
            placeholder="••••••••"
          />
        </label>
        <div className="maina-profile-unlock-actions">
          <button type="button" className="maina-connect-primary" onClick={() => void handleUnlock()}>
            Unlock profile
          </button>
          <button type="button" className="maina-connect-secondary" onClick={onBack}>
            Back to jobs
          </button>
          <button type="button" className="maina-connect-secondary" onClick={onSignOut}>
            Log out
          </button>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="maina-profile-unlock maina-profile-unlock--loading">
        <div className="maina-connect-spinner" aria-hidden />
        <p className="maina-connect-title">Loading profile…</p>
      </div>
    );
  }

  return (
    <PanelOnboardingWizard
      layoutMode="profile"
      sessionToken={sessionToken}
      initialSnapshot={snapshot}
      initialStep={0}
      initialMaxUnlocked={ONBOARDING_WIZARD_LAST_STEP_INDEX}
      formError=""
      onSignOut={onSignOut}
      onPersist={async (args) => {
        await persistCandidateProfile(args.snapshot, vaultPwd, args.openRouterKeyOverride ?? null);
      }}
      onComplete={async () => {}}
      onBackToJobs={onBack}
      profileVaultPassword={vaultPwd}
      profileUsernameInitial={username}
      profileOpenRouterKeyInitial={openRouterFromVault}
      onSaveProfile={saveProfileBundle}
    />
  );
}
