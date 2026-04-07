import { useState } from "react";

import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { PanelOnboardingWizard } from "./panel-onboarding-wizard";

type PanelConnectGateProps = {
  loading: boolean;
  loggedIn: boolean;
  postLoginNeedsVault: boolean;
  needsOnboarding: boolean;
  onboardingWizardBoot: {
    snapshot: OnboardingFormSnapshot;
    step: number;
    maxUnlocked: number;
  } | null;
  error: string;
  onRegister: (username: string, password: string, confirm: string, openRouterKey: string) => void;
  onLogin: (username: string, password: string) => void;
  onVaultRecovery: (openRouterKey: string) => void;
  onPersistOnboarding: (args: {
    nextStep: number;
    maxUnlocked: number;
    snapshot: OnboardingFormSnapshot;
  }) => Promise<void>;
  onCompleteOnboarding: (snapshot: OnboardingFormSnapshot) => Promise<void>;
  onSignOut: () => void;
};

export function PanelConnectGate(props: PanelConnectGateProps) {
  const {
    loading,
    loggedIn,
    postLoginNeedsVault,
    needsOnboarding,
    onboardingWizardBoot,
    error,
    onRegister,
    onLogin,
    onVaultRecovery,
    onPersistOnboarding,
    onCompleteOnboarding,
    onSignOut,
  } = props;

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [openRouterKey, setOpenRouterKey] = useState("");

  if (loading) {
    return (
      <div className="maina-connect">
        <div className="maina-connect-card maina-connect-card--loading" aria-busy>
          <div className="maina-connect-spinner" />
          <p className="maina-connect-title">Loading…</p>
        </div>
      </div>
    );
  }

  if (loggedIn && postLoginNeedsVault) {
    return (
      <div className="maina-connect">
        <div className="maina-connect-card">
          <p className="maina-connect-kicker">This device</p>
          <h2 className="maina-connect-title">Add your OpenRouter key</h2>
          <p className="maina-connect-copy">
            No encrypted backup was found for this account yet, or you are on a new device. Paste your OpenRouter
            API key. It is stored encrypted on our servers and used only from your browser to call OpenRouter.
          </p>
          <label className="maina-connect-label">
            <span>OpenRouter API key</span>
            <input
              type="password"
              className="maina-connect-input"
              value={openRouterKey}
              onChange={(e) => setOpenRouterKey(e.target.value)}
              autoComplete="off"
              placeholder="sk-or-…"
            />
          </label>
          {error ? <p className="maina-connect-error">{error}</p> : null}
          <button
            type="button"
            className="maina-connect-primary"
            onClick={() => onVaultRecovery(openRouterKey)}
          >
            Save and continue
          </button>
          <button type="button" className="maina-connect-secondary" onClick={onSignOut}>
            Log out
          </button>
        </div>
      </div>
    );
  }

  if (loggedIn && needsOnboarding) {
    if (onboardingWizardBoot) {
      return (
        <PanelOnboardingWizard
          initialSnapshot={onboardingWizardBoot.snapshot}
          initialStep={onboardingWizardBoot.step}
          initialMaxUnlocked={onboardingWizardBoot.maxUnlocked}
          formError={error}
          onSignOut={onSignOut}
          onPersist={onPersistOnboarding}
          onComplete={onCompleteOnboarding}
        />
      );
    }

    return (
      <div className="maina-connect">
        <div className="maina-connect-card">
          <p className="maina-connect-error">Could not load onboarding. Try logging out and back in.</p>
          <button type="button" className="maina-connect-primary" onClick={onSignOut}>
            Log out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="maina-connect">
      <div className="maina-connect-card">
        <p className="maina-connect-kicker">Maina</p>
        <h2 className="maina-connect-title">Account</h2>
        <p className="maina-connect-copy">
          Create a username and password to save an encrypted backup of your settings (including your OpenRouter key)
          if you switch browsers or lose local data. Your API key is only sent to OpenRouter from this extension, not
          read by us in plain text.
        </p>
        <div className="maina-connect-tabs">
          <button
            type="button"
            className={authTab === "login" ? "maina-connect-tab maina-connect-tab--active" : "maina-connect-tab"}
            onClick={() => setAuthTab("login")}
          >
            Log in
          </button>
          <button
            type="button"
            className={authTab === "register" ? "maina-connect-tab maina-connect-tab--active" : "maina-connect-tab"}
            onClick={() => setAuthTab("register")}
          >
            Create account
          </button>
        </div>
        <label className="maina-connect-label">
          <span>Username</span>
          <input
            type="text"
            className="maina-connect-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="maina-connect-label">
          <span>Password</span>
          <input
            type="password"
            className="maina-connect-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={authTab === "register" ? "new-password" : "current-password"}
          />
        </label>
        {authTab === "register" ? (
          <>
            <label className="maina-connect-label">
              <span>Confirm password</span>
              <input
                type="password"
                className="maina-connect-input"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label className="maina-connect-label">
              <span>OpenRouter API key</span>
              <input
                type="password"
                className="maina-connect-input"
                value={openRouterKey}
                onChange={(e) => setOpenRouterKey(e.target.value)}
                autoComplete="off"
                placeholder="sk-or-…"
              />
            </label>
          </>
        ) : null}
        {error ? <p className="maina-connect-error">{error}</p> : null}
        {authTab === "login" ? (
          <button type="button" className="maina-connect-primary" onClick={() => onLogin(username, password)}>
            Log in
          </button>
        ) : (
          <button
            type="button"
            className="maina-connect-primary"
            onClick={() => onRegister(username, password, confirm, openRouterKey)}
          >
            Create account
          </button>
        )}
      </div>
    </div>
  );
}
