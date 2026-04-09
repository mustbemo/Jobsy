import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { MSG } from "../lib/messages";
import {
  buildApplyFormPrompt,
  buildJobQaChatPayload,
  buildJobSummaryCopilotMessages,
  buildMatchCopilotMessages,
} from "../lib/prompts";
import { parseApplyAnswersJson, parseApplyAnswersPartial } from "../lib/apply-parse";
import { mapExtensionRuntimeUnknown } from "../lib/extension-context";
import { streamChatViaBackground } from "../lib/openrouter-via-background";
import { getBuildTimeApiKeyFallback } from "../lib/storage";
import { getResume } from "../lib/resume";
import { parseAssistantContent } from "../lib/assistant-parse";
import { parseMatchAnalysis } from "../lib/match-parse";
import type { ApplyFormField } from "../lib/extractor";
import type { ApplyDraftItem, JobData, ChatMessage, MatchAnalysis } from "../lib/types";
import type { ProfileSaveBundle } from "./panel-types";
import type { TabId } from "./tab-config";
import { broadcastAccountUpdated } from "../lib/account-broadcast";
import {
  clearMainaUserStorage,
  clearVaultPasswordSession,
  loadMainaUserSnapshot,
  loadVaultPasswordForSession,
  saveMainaSession,
  saveOnboardingCompleteLocal,
  saveOpenRouterKeyLocal,
  saveVaultPasswordSession,
} from "../lib/maina-user-storage";
import {
  mainaApiGetVault,
  mainaApiLogin,
  mainaApiLogout,
  mainaApiPutVault,
  mainaApiRegister,
  mainaApiUpdateCredentials,
} from "../lib/maina-api-client";
import { encryptVault, decryptVault } from "../lib/vault-crypto";
import {
  defaultVault,
  normalizeMainaVault,
  ONBOARDING_FLOW_VERSION,
  ONBOARDING_WIZARD_LAST_STEP_INDEX,
  type MainaVaultV1,
} from "../lib/maina-vault-types";
import type { OnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { emptyOnboardingFormSnapshot } from "../../lib/onboarding-dev-prefill";
import { sendRuntimeMessage } from "../lib/runtime-messaging";

function normUsername(u: string) {
  return u.trim().toLowerCase();
}

function raceTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]);
}

export function useMainaPanel(embedded: boolean) {
  const [jobData, setJobData] = useState<JobData | null>(null);
  const [pageUrl, setPageUrl] = useState("");
  const [activeTab, setActiveTab] = useState<TabId>("summary");

  const [summaryText, setSummaryText] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryErr, setSummaryErr] = useState("");

  const [matchText, setMatchText] = useState("");
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchErr, setMatchErr] = useState("");

  const [formDraft, setFormDraft] = useState<{ items: ApplyDraftItem[] } | null>(null);
  const [formDraftRaw, setFormDraftRaw] = useState("");
  const [applyPhase, setApplyPhase] = useState<"idle" | "extracting" | "generating">("idle");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [globalErr, setGlobalErr] = useState("");

  const [accountLoading, setAccountLoading] = useState(true);
  const [accountUsername, setAccountUsername] = useState<string | null>(null);
  const [mainaSessionToken, setMainaSessionToken] = useState<string | null>(null);
  const [openRouterKeyState, setOpenRouterKeyState] = useState<string | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [vaultResumeSnippet, setVaultResumeSnippet] = useState("");
  const [postLoginNeedsVault, setPostLoginNeedsVault] = useState(false);
  const [connectGateError, setConnectGateError] = useState("");
  const [onboardingVaultUnlocked, setOnboardingVaultUnlocked] = useState(false);
  const [onboardingWizardBoot, setOnboardingWizardBoot] = useState<{
    snapshot: OnboardingFormSnapshot;
    step: number;
    maxUnlocked: number;
  } | null>(null);
  const [vaultHydratePending, setVaultHydratePending] = useState(false);
  const [panelView, setPanelView] = useState<"jobs" | "profile">("jobs");

  /** Password kept only until onboarding finishes or sign-out (for encrypting vault uploads). */
  const passwordForVaultRef = useRef<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const jobKey = jobData?.url ?? "";

  useEffect(() => {
    setSummaryText("");
    setSummaryErr("");
    setMatchText("");
    setMatchErr("");
    setFormDraft(null);
    setFormDraftRaw("");
    setMessages([]);
    setGlobalErr("");
  }, [jobKey]);

  const prevSnapshotTokenRef = useRef<string | null>(null);

  const applyLocalSnapshot = useCallback(async () => {
    const s = await loadMainaUserSnapshot();
    const fallback = getBuildTimeApiKeyFallback();
    const key = s.openRouterKey?.trim() ? s.openRouterKey : fallback || null;
    const token = s.sessionToken?.trim() ? s.sessionToken : null;
    const user = s.sessionToken?.trim() && s.username?.trim() ? s.username.trim() : null;

    const sessionChanged = token !== prevSnapshotTokenRef.current;
    prevSnapshotTokenRef.current = token;

    setMainaSessionToken(token);
    setAccountUsername(user);
    setOpenRouterKeyState(key);
    setOnboardingComplete(s.onboardingComplete);
    setPostLoginNeedsVault(false);

    if (!token || sessionChanged) {
      passwordForVaultRef.current = null;
      setOnboardingVaultUnlocked(false);
      setOnboardingWizardBoot(null);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      setAccountLoading(true);
      try {
        await applyLocalSnapshot();
      } catch {
        /* invalid extension context or storage */
      } finally {
        setAccountLoading(false);
      }
    })();
  }, [applyLocalSnapshot]);

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "visible") {
        void applyLocalSnapshot().catch(() => {});
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [applyLocalSnapshot]);

  const extensionFullSignOut = useCallback(
    async (sessionToken: string | null, opts?: { fireAndForgetLogout?: boolean }) => {
      setConnectGateError("");
      setOnboardingVaultUnlocked(false);
      setOnboardingWizardBoot(null);
      setPanelView("jobs");
      await clearMainaUserStorage();
      passwordForVaultRef.current = null;
      setAccountUsername(null);
      setMainaSessionToken(null);
      setOpenRouterKeyState(null);
      setOnboardingComplete(false);
      setVaultResumeSnippet("");
      setPostLoginNeedsVault(false);
      if (sessionToken) {
        if (opts?.fireAndForgetLogout) {
          void mainaApiLogout(sessionToken).catch(() => {});
        } else {
          try {
            await Promise.race([
              mainaApiLogout(sessionToken),
              new Promise<void>((r) => setTimeout(r, 8000)),
            ]);
          } catch {
            /* ignore */
          }
        }
      }
      broadcastAccountUpdated();
    },
    [],
  );

  const signOutAccount = useCallback(() => {
    void (async () => {
      const snap = await loadMainaUserSnapshot();
      await extensionFullSignOut(snap.sessionToken);
    })();
  }, [extensionFullSignOut]);

  useEffect(() => {
    if (accountLoading) return;
    if (!accountUsername || !mainaSessionToken) return;
    if (onboardingVaultUnlocked) {
      setVaultHydratePending(false);
      return;
    }

    let cancelled = false;
    const token = mainaSessionToken;
    const user = accountUsername;

    setVaultHydratePending(true);

    void (async () => {
      try {
        let pwd: string | null;
        try {
          pwd = await raceTimeout(loadVaultPasswordForSession(user), 5000);
        } catch {
          pwd = null;
        }
        if (cancelled) return;
        if (!pwd) {
          // No vault password available (session storage cleared or inaccessible).
          // Don't nuke the session — just leave the UI in a "vault locked" state
          // so the user can log out and back in manually without affecting other tabs.
          return;
        }
        try {
          const { encryptedPayload } = await raceTimeout(mainaApiGetVault(token), 15000);
          if (cancelled) return;
          if (!encryptedPayload) {
            passwordForVaultRef.current = pwd;
            setPostLoginNeedsVault(true);
            setOpenRouterKeyState(null);
            setOnboardingVaultUnlocked(true);
            setOnboardingWizardBoot({
              snapshot: emptyOnboardingFormSnapshot(),
              step: 0,
              maxUnlocked: 0,
            });
            return;
          }
          const rawVault = await decryptVault(pwd, user, encryptedPayload);
          const vault = normalizeMainaVault(rawVault);
          await saveOpenRouterKeyLocal(vault.openRouterKey);
          await saveOnboardingCompleteLocal(vault.onboardingComplete);
          if (cancelled) return;
          setOpenRouterKeyState(vault.openRouterKey);
          setOnboardingComplete(vault.onboardingComplete);
          const summary =
            vault.candidateProfile?.basics.summary?.trim() || vault.resumeSnippet?.trim() || "";
          setVaultResumeSnippet(summary);
          setPostLoginNeedsVault(false);
          if (!vault.onboardingComplete) {
            passwordForVaultRef.current = pwd;
            setOnboardingVaultUnlocked(true);
            setOnboardingWizardBoot({
              snapshot: vault.candidateProfile ?? emptyOnboardingFormSnapshot(),
              step: vault.candidateWizardStep ?? 0,
              maxUnlocked: vault.candidateWizardMaxUnlocked ?? 0,
            });
          } else {
            passwordForVaultRef.current = null;
            setOnboardingVaultUnlocked(false);
            setOnboardingWizardBoot(null);
          }
        } catch {
          await clearVaultPasswordSession();
        }
      } finally {
        if (!cancelled) setVaultHydratePending(false);
      }
    })();

    return () => {
      cancelled = true;
      setVaultHydratePending(false);
    };
  }, [
    accountLoading,
    accountUsername,
    mainaSessionToken,
    onboardingComplete,
    onboardingVaultUnlocked,
    extensionFullSignOut,
  ]);

  const submitRegister = useCallback(
    async (username: string, password: string, confirm: string, openRouterKey: string) => {
      setConnectGateError("");
      if (password !== confirm) {
        setConnectGateError("Passwords do not match.");
        return;
      }
      try {
        const { token, username: u } = await mainaApiRegister(username, password);
        await saveMainaSession(token, u);
        await saveOpenRouterKeyLocal(openRouterKey.trim());
        await saveOnboardingCompleteLocal(false);
        const vault = normalizeMainaVault(defaultVault(openRouterKey.trim()));
        const enc = await encryptVault(password, u, vault);
        await mainaApiPutVault(token, enc);
        passwordForVaultRef.current = password;
        setMainaSessionToken(token);
        setAccountUsername(u);
        setOpenRouterKeyState(openRouterKey.trim());
        setOnboardingComplete(false);
        setVaultResumeSnippet("");
        setOnboardingVaultUnlocked(true);
        setOnboardingWizardBoot({
          snapshot: vault.candidateProfile ?? emptyOnboardingFormSnapshot(),
          step: vault.candidateWizardStep ?? 0,
          maxUnlocked: vault.candidateWizardMaxUnlocked ?? 0,
        });
        await saveVaultPasswordSession(u, password);
        broadcastAccountUpdated();
      } catch (e) {
        setConnectGateError(e instanceof Error ? e.message : "Could not create account.");
      }
    },
    [],
  );

  const submitLogin = useCallback(async (username: string, password: string) => {
    setConnectGateError("");
    try {
      const { token, username: u } = await mainaApiLogin(username, password);
      await saveMainaSession(token, u);
      const { encryptedPayload } = await mainaApiGetVault(token);
      if (!encryptedPayload) {
        passwordForVaultRef.current = password;
        setMainaSessionToken(token);
        setAccountUsername(u);
        setPostLoginNeedsVault(true);
        setOpenRouterKeyState(null);
        setOnboardingComplete(false);
        setOnboardingVaultUnlocked(true);
        setOnboardingWizardBoot({
          snapshot: emptyOnboardingFormSnapshot(),
          step: 0,
          maxUnlocked: 0,
        });
        await saveVaultPasswordSession(u, password);
        broadcastAccountUpdated();
        return;
      }
      const rawVault = await decryptVault(password, u, encryptedPayload);
      const vault = normalizeMainaVault(rawVault);
      await saveOpenRouterKeyLocal(vault.openRouterKey);
      await saveOnboardingCompleteLocal(vault.onboardingComplete);
      setMainaSessionToken(token);
      setAccountUsername(u);
      setOpenRouterKeyState(vault.openRouterKey);
      setOnboardingComplete(vault.onboardingComplete);
      const summary =
        vault.candidateProfile?.basics.summary?.trim() || vault.resumeSnippet?.trim() || "";
      setVaultResumeSnippet(summary);
      setPostLoginNeedsVault(false);
      if (!vault.onboardingComplete) {
        passwordForVaultRef.current = password;
        setOnboardingVaultUnlocked(true);
        setOnboardingWizardBoot({
          snapshot: vault.candidateProfile ?? emptyOnboardingFormSnapshot(),
          step: vault.candidateWizardStep ?? 0,
          maxUnlocked: vault.candidateWizardMaxUnlocked ?? 0,
        });
        await saveVaultPasswordSession(u, password);
      } else {
        passwordForVaultRef.current = null;
        setOnboardingVaultUnlocked(false);
        setOnboardingWizardBoot(null);
        await saveVaultPasswordSession(u, password);
      }
      broadcastAccountUpdated();
    } catch (e) {
      setConnectGateError(e instanceof Error ? e.message : "Login failed.");
    }
  }, []);

  const submitVaultRecovery = useCallback(
    async (openRouterKey: string) => {
      setConnectGateError("");
      const pwd = passwordForVaultRef.current;
      const token = mainaSessionToken;
      const user = accountUsername;
      if (!pwd || !token || !user) {
        setConnectGateError("Session expired. Please log in again.");
        return;
      }
      try {
        const vault = normalizeMainaVault(defaultVault(openRouterKey.trim()));
        const enc = await encryptVault(pwd, user, vault);
        await mainaApiPutVault(token, enc);
        await saveOpenRouterKeyLocal(openRouterKey.trim());
        setOpenRouterKeyState(openRouterKey.trim());
        setPostLoginNeedsVault(false);
        passwordForVaultRef.current = pwd;
        setOnboardingVaultUnlocked(true);
        setOnboardingWizardBoot({
          snapshot: vault.candidateProfile ?? emptyOnboardingFormSnapshot(),
          step: vault.candidateWizardStep ?? 0,
          maxUnlocked: vault.candidateWizardMaxUnlocked ?? 0,
        });
        await saveVaultPasswordSession(user, pwd);
        broadcastAccountUpdated();
      } catch (e) {
        setConnectGateError(e instanceof Error ? e.message : "Could not save your key.");
      }
    },
    [mainaSessionToken, accountUsername],
  );

  const persistOnboardingWizard = useCallback(
    async (args: {
      nextStep: number;
      maxUnlocked: number;
      snapshot: OnboardingFormSnapshot;
      openRouterKeyOverride?: string;
    }) => {
      const pwd = passwordForVaultRef.current;
      const token = mainaSessionToken;
      const user = accountUsername;
      const key =
        (args.openRouterKeyOverride?.trim() ? args.openRouterKeyOverride.trim() : null) ??
        openRouterKeyState ??
        getBuildTimeApiKeyFallback();
      if (!pwd || !token || !user || !key) {
        throw new Error("Missing session or API key. Log in again.");
      }
      const vault: MainaVaultV1 = normalizeMainaVault({
        v: 1,
        openRouterKey: key,
        onboardingComplete: false,
        onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
        headline: args.snapshot.basics.headline.trim(),
        resumeSnippet: args.snapshot.basics.summary.trim(),
        candidateProfile: args.snapshot,
        candidateWizardStep: args.nextStep,
        candidateWizardMaxUnlocked: args.maxUnlocked,
      });
      const enc = await encryptVault(pwd, user, vault);
      await mainaApiPutVault(token, enc);
      broadcastAccountUpdated();
    },
    [mainaSessionToken, accountUsername, openRouterKeyState],
  );

  const persistCandidateProfile = useCallback(
    async (
      snapshot: OnboardingFormSnapshot,
      vaultPassword: string,
      openRouterKeyOverride?: string | null,
    ) => {
      setConnectGateError("");
      const token = mainaSessionToken;
      const user = accountUsername;
      const key =
        (openRouterKeyOverride?.trim() ? openRouterKeyOverride.trim() : null) ??
        openRouterKeyState ??
        getBuildTimeApiKeyFallback();
      if (!token || !user || !key) {
        throw new Error("Session expired. Log in again.");
      }
      let pwd = vaultPassword.trim();
      if (!pwd && user) {
        pwd = (await loadVaultPasswordForSession(user))?.trim() ?? "";
      }
      if (!pwd) {
        throw new Error("Sign out and sign in again, then save.");
      }
      const headline = snapshot.basics.headline.trim();
      const summary = snapshot.basics.summary.trim();
      const vault: MainaVaultV1 = normalizeMainaVault({
        v: 1,
        openRouterKey: key,
        onboardingComplete: true,
        onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
        headline,
        resumeSnippet: summary,
        candidateProfile: snapshot,
        candidateWizardStep: ONBOARDING_WIZARD_LAST_STEP_INDEX,
        candidateWizardMaxUnlocked: ONBOARDING_WIZARD_LAST_STEP_INDEX,
      });
      const enc = await encryptVault(pwd, user, vault);
      await mainaApiPutVault(token, enc);
      setVaultResumeSnippet(summary);
      broadcastAccountUpdated();
    },
    [mainaSessionToken, accountUsername, openRouterKeyState],
  );

  const saveProfileBundle = useCallback(
    async (bundle: ProfileSaveBundle) => {
      setConnectGateError("");
      const token = mainaSessionToken;
      let encUser = accountUsername;
      if (!token || !encUser) {
        throw new Error("Session expired. Log in again.");
      }

      let pwdForVault = bundle.vaultPassword.trim();
      if (!pwdForVault && encUser) {
        pwdForVault = (await loadVaultPasswordForSession(encUser))?.trim() ?? "";
      }
      if (!pwdForVault) {
        throw new Error("Sign out and sign in again, then save.");
      }

      const uWant = normUsername(bundle.editUsername);
      const uNow = normUsername(encUser);
      const wantUser = bundle.editUsername.trim().length > 0 && uWant !== uNow;
      const newP = bundle.newPassword.trim();
      const wantPass = newP.length > 0;
      if (wantPass && newP !== bundle.confirmPassword.trim()) {
        throw new Error("New passwords do not match");
      }

      if (wantUser || wantPass) {
        const res = await mainaApiUpdateCredentials(token, {
          currentPassword: pwdForVault,
          newUsername: wantUser ? bundle.editUsername.trim() : undefined,
          newPassword: wantPass ? newP : undefined,
        });
        encUser = res.username;
        await saveMainaSession(token, encUser);
        setAccountUsername(encUser);
      }

      const encPwd = wantPass ? newP : pwdForVault;
      if (wantPass) {
        await saveVaultPasswordSession(encUser, encPwd);
      }

      const orKey =
        bundle.openRouterKey.trim() ||
        openRouterKeyState ||
        getBuildTimeApiKeyFallback() ||
        "";
      if (!orKey) {
        throw new Error("OpenRouter API key is required.");
      }

      const headline = bundle.snapshot.basics.headline.trim();
      const summary = bundle.snapshot.basics.summary.trim();
      const vault: MainaVaultV1 = normalizeMainaVault({
        v: 1,
        openRouterKey: orKey,
        onboardingComplete: true,
        onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
        headline,
        resumeSnippet: summary,
        candidateProfile: bundle.snapshot,
        candidateWizardStep: ONBOARDING_WIZARD_LAST_STEP_INDEX,
        candidateWizardMaxUnlocked: ONBOARDING_WIZARD_LAST_STEP_INDEX,
      });
      const enc = await encryptVault(encPwd, encUser, vault);
      await mainaApiPutVault(token, enc);
      await saveVaultPasswordSession(encUser, encPwd);
      await saveOpenRouterKeyLocal(orKey);
      setOpenRouterKeyState(orKey);
      setVaultResumeSnippet(summary);
      broadcastAccountUpdated();
    },
    [mainaSessionToken, accountUsername, openRouterKeyState],
  );

  const completeOnboardingWizard = useCallback(
    async (snapshot: OnboardingFormSnapshot) => {
      setConnectGateError("");
      const pwd = passwordForVaultRef.current;
      const token = mainaSessionToken;
      const user = accountUsername;
      const key = openRouterKeyState ?? getBuildTimeApiKeyFallback();
      if (!pwd || !token || !user || !key) {
        setConnectGateError("Missing session or API key. Log in again.");
        return;
      }
      try {
        const headline = snapshot.basics.headline.trim();
        const summary = snapshot.basics.summary.trim();
        const vault: MainaVaultV1 = normalizeMainaVault({
          v: 1,
          openRouterKey: key,
          onboardingComplete: true,
          onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
          headline,
          resumeSnippet: summary,
          candidateProfile: snapshot,
          candidateWizardStep: ONBOARDING_WIZARD_LAST_STEP_INDEX,
          candidateWizardMaxUnlocked: ONBOARDING_WIZARD_LAST_STEP_INDEX,
        });
        const enc = await encryptVault(pwd, user, vault);
        await mainaApiPutVault(token, enc);
        await saveOnboardingCompleteLocal(true);
        setOnboardingComplete(true);
        setVaultResumeSnippet(summary);
        passwordForVaultRef.current = null;
        setOnboardingWizardBoot(null);
        setOnboardingVaultUnlocked(false);
        await saveVaultPasswordSession(user, pwd);
        broadcastAccountUpdated();
      } catch (e) {
        setConnectGateError(e instanceof Error ? e.message : "Could not finish setup.");
      }
    },
    [mainaSessionToken, accountUsername, openRouterKeyState],
  );

  const fetchJobData = useCallback(() => {
    void (async () => {
      const res = await sendRuntimeMessage<{ data?: JobData }>({ type: MSG.GET_JOB_DATA });
      if (res?.data) {
        setJobData(res.data);
        setPageUrl(res.data.url ?? "");
      } else {
        setJobData(null);
      }
    })();

    if (embedded) {
      setPageUrl(window.location.href);
      return;
    }

    // Content scripts have no chrome.tabs; extension reload can invalidate APIs.
    try {
      if (chrome.tabs && typeof chrome.tabs.query === "function") {
        void chrome.tabs
          .query({ active: true, lastFocusedWindow: true })
          .then(([tab]) => {
            if (tab?.url) setPageUrl(tab.url);
          })
          .catch(() => {});
      }
    } catch {
      /* Extension context invalidated */
    }
  }, [embedded]);

  useEffect(() => {
    if (embedded) setPageUrl(window.location.href);
  }, [embedded]);

  useEffect(() => {
    fetchJobData();
  }, [fetchJobData]);

  useEffect(() => {
    function onMessage(message: { type?: string; url?: string }) {
      if (message?.type === MSG.TAB_URL_CHANGED) {
        if (message.url) setPageUrl(message.url);
        setTimeout(fetchJobData, 800);
        return;
      }
      if (message?.type === MSG.MAINA_ACCOUNT_UPDATED) {
        void applyLocalSnapshot().catch(() => {});
      }
    }
    try {
      chrome.runtime.onMessage.addListener(onMessage);
    } catch {
      return;
    }
    return () => {
      try {
        chrome.runtime.onMessage.removeListener(onMessage);
      } catch {
        /* invalid context */
      }
    };
  }, [fetchJobData, applyLocalSnapshot]);

  useEffect(() => {
    if (activeTab !== "chat") return;
    requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });
  }, [messages, activeTab]);

  const abortActive = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const newAbort = useCallback(() => {
    abortActive();
    const c = new AbortController();
    abortRef.current = c;
    return c;
  }, [abortActive]);

  const ensureApi = useCallback((): string | null => {
    const k = (openRouterKeyState ?? getBuildTimeApiKeyFallback()).trim();
    if (!k) {
      setGlobalErr("Add your OpenRouter API key in the side panel setup.");
      return null;
    }
    setGlobalErr("");
    return k;
  }, [openRouterKeyState]);

  const getResumeForPrompt = useCallback(() => {
    const v = vaultResumeSnippet.trim();
    if (v) return v;
    return getResume();
  }, [vaultResumeSnippet]);

  const refreshJob = useCallback(async (): Promise<JobData | null> => {
    const res = await sendRuntimeMessage<{ data?: JobData }>({ type: MSG.GET_JOB_DATA });
    if (res?.data) {
      setJobData(res.data);
      return res.data;
    }
    return jobData;
  }, [jobData]);

  const runSummary = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    const job = jobData ?? (await refreshJob());
    if (!job) {
      setSummaryErr("Open a job page first.");
      return;
    }
    setSummaryErr("");
    setSummaryLoading(true);
    setSummaryText("");
    const ctrl = newAbort();
    try {
      const msgs = buildJobSummaryCopilotMessages(job);
      let acc = "";
      for await (const chunk of streamChatViaBackground(apiKey, msgs, ctrl.signal)) {
        if (chunk.done) break;
        acc += chunk.content;
        setSummaryText(acc);
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setSummaryErr(mapExtensionRuntimeUnknown(err));
      }
    } finally {
      setSummaryLoading(false);
      abortRef.current = null;
    }
  }, [ensureApi, jobData, newAbort, refreshJob]);

  const runMatch = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    const job = jobData ?? (await refreshJob());
    if (!job) {
      setMatchErr("Open a job page first.");
      return;
    }
    setMatchErr("");
    setMatchLoading(true);
    setMatchText("");
    const ctrl = newAbort();
    try {
      const resume = getResumeForPrompt();
      const msgs = buildMatchCopilotMessages(job, resume);
      let acc = "";
      for await (const chunk of streamChatViaBackground(apiKey, msgs, ctrl.signal)) {
        if (chunk.done) break;
        acc += chunk.content;
        setMatchText(acc);
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setMatchErr(mapExtensionRuntimeUnknown(err));
      }
    } finally {
      setMatchLoading(false);
      abortRef.current = null;
    }
  }, [ensureApi, getResumeForPrompt, jobData, newAbort, refreshJob]);

  const draftApplyFromForm = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    const job = jobData ?? (await refreshJob());
    if (!job) {
      setGlobalErr("Open a job page first.");
      return;
    }
    setGlobalErr("");
    setApplyPhase("extracting");

    type ExtractResult = {
      ok?: boolean;
      fields?: ApplyFormField[];
      message?: string;
    };

    const extractResult = await sendRuntimeMessage<ExtractResult>({ type: MSG.EXTRACT_APPLY_FIELDS });
    if (extractResult == null) {
      setGlobalErr("Could not reach the job page.");
      setApplyPhase("idle");
      return;
    }

    if (!extractResult.ok || !extractResult.fields?.length) {
      setGlobalErr(extractResult?.message ?? "Could not read the apply form.");
      setApplyPhase("idle");
      return;
    }

    const fields = extractResult.fields;
    setApplyPhase("generating");
    setFormDraft(null);
    setFormDraftRaw("");
    const resume = getResumeForPrompt();
    const payload = buildApplyFormPrompt(resume, job, fields);
    const ctrl = newAbort();
    let accumulated = "";
    try {
      for await (const chunk of streamChatViaBackground(apiKey, payload, ctrl.signal)) {
        if (chunk.done) break;
        accumulated += chunk.content;
        const partialRows = parseApplyAnswersPartial(accumulated).sort((a, b) => a.i - b.i);
        if (partialRows.length > 0) {
          const partialItems: ApplyDraftItem[] = partialRows.map((row) => ({
            index: row.i,
            label: fields[row.i]?.label ?? `Field ${row.i}`,
            answer: row.a,
          }));
          setFormDraft({ items: partialItems });
        }
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setGlobalErr(mapExtensionRuntimeUnknown(err));
      }
      setApplyPhase("idle");
      abortRef.current = null;
      return;
    } finally {
      abortRef.current = null;
    }

    if (ctrl.signal.aborted) {
      setApplyPhase("idle");
      return;
    }

    const parsed = parseApplyAnswersJson(accumulated);
    const sorted = parsed ? [...parsed].sort((a, b) => a.i - b.i) : [];
    const items: ApplyDraftItem[] = sorted.map((row) => ({
      index: row.i,
      label: fields[row.i]?.label ?? `Field ${row.i}`,
      answer: row.a,
    }));

    if (parsed && items.length > 0) {
      setFormDraft({ items });
      setFormDraftRaw("");
    } else {
      setFormDraft(null);
      setFormDraftRaw(
        `${accumulated}\n\n_(Could not parse structured answers; copy useful lines manually.)_`,
      );
    }
    setApplyPhase("idle");
  }, [ensureApi, getResumeForPrompt, jobData, newAbort, refreshJob]);

  const fillApplyOnPage = useCallback(async () => {
    if (!formDraft?.items.length) return;
    setGlobalErr("");
    const answers = formDraft.items.map((it) => ({ i: it.index, a: it.answer }));
    const res = await sendRuntimeMessage<{ ok?: boolean; message?: string }>({
      type: MSG.FILL_APPLY_FIELDS,
      answers,
    });
    if (res == null) {
      setGlobalErr("Could not reach the job page.");
      return;
    }
    if (!res.ok) setGlobalErr(res.message ?? "Could not fill the form.");
  }, [formDraft]);

  const sendChat = useCallback(async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || chatLoading) return;

    setGlobalErr("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInputValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    const apiKey = ensureApi();
    if (!apiKey) return;

    const currentJob = jobData ?? (await refreshJob());
    if (!currentJob) {
      setGlobalErr("No job data. Open a Wellfound job first.");
      setMessages((prev) => prev.slice(0, -1));
      return;
    }

    const resume = getResumeForPrompt();
    const historyForPayload = messages;
    const payload = buildJobQaChatPayload(resume, currentJob, historyForPayload, trimmed);

    setChatLoading(true);
    const ctrl = newAbort();
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    let accumulated = "";
    try {
      for await (const chunk of streamChatViaBackground(apiKey, payload, ctrl.signal)) {
        if (chunk.done) break;
        accumulated += chunk.content;
        const text = accumulated;
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: "assistant", content: text };
          return next;
        });
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setGlobalErr(mapExtensionRuntimeUnknown(err));
        setMessages((prev) => {
          if (prev.length && prev[prev.length - 1].content === "") {
            return prev.slice(0, -1);
          }
          return prev;
        });
      }
    } finally {
      setChatLoading(false);
      abortRef.current = null;
    }
  }, [chatLoading, ensureApi, getResumeForPrompt, jobData, messages, newAbort, refreshJob]);

  function autoResizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }

  function handleChatKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendChat(inputValue);
    }
  }

  const jobContextDisplay = useMemo((): {
    title: string;
    subtitle: string;
    tone: "default" | "error";
  } => {
    if (jobData?.title) {
      const role = jobData.title.trim();
      const company = jobData.company?.trim();
      const line = company ? `${role} - ${company}` : role;
      return { title: line, subtitle: "", tone: "default" };
    }

    if (!pageUrl) {
      return {
        title: "No tab open",
        subtitle: "Open a tab and navigate to a Wellfound job listing.",
        tone: "error",
      };
    }

    try {
      const u = new URL(pageUrl);
      const host = u.hostname.replace(/^www\./i, "").toLowerCase();
      const onWellfound = host === "wellfound.com" || host.endsWith(".wellfound.com");

      if (onWellfound) {
        return {
          title: "No job open",
          subtitle: "Open a specific job post — browsing /jobs or company pages isn’t a single listing.",
          tone: "error",
        };
      }

      return {
        title: "Not on Wellfound",
        subtitle: "This panel works on wellfound.com job posts.",
        tone: "error",
      };
    } catch {
      return {
        title: "Can’t read this page",
        subtitle: "",
        tone: "error",
      };
    }
  }, [jobData, pageUrl]);

  const matchParsed = parseAssistantContent(matchText, !matchLoading);
  const matchAnalysis: MatchAnalysis | null = useMemo(() => {
    if (!matchText.trim()) return null;
    return parseMatchAnalysis(matchText);
  }, [matchText]);

  const matchScore =
    matchAnalysis !== null
      ? matchAnalysis.score
      : matchText
        ? matchParsed.score
        : null;
  const matchBodyText = matchLoading
    ? matchText
    : matchText.replace(/^SCORE:\s*\d+\s*\n?/im, "").trim();

  const anyLoading = summaryLoading || matchLoading || chatLoading || applyPhase !== "idle";

  const panelBootLoading = useMemo(
    () => accountLoading || vaultHydratePending,
    [accountLoading, vaultHydratePending],
  );

  /** After profile unlock (password saved to session), sync resume snippet + API key for copilots. */
  const refreshVaultFromSessionPassword = useCallback(async () => {
    const token = mainaSessionToken;
    const user = accountUsername;
    if (!token || !user) return;
    const pwd = (await loadVaultPasswordForSession(user))?.trim() ?? "";
    if (!pwd) return;
    try {
      const { encryptedPayload } = await mainaApiGetVault(token);
      if (!encryptedPayload) return;
      const rawVault = await decryptVault(pwd, user, encryptedPayload);
      const vault = normalizeMainaVault(rawVault);
      await saveOpenRouterKeyLocal(vault.openRouterKey);
      setOpenRouterKeyState(vault.openRouterKey);
      const summary =
        vault.candidateProfile?.basics.summary?.trim() || vault.resumeSnippet?.trim() || "";
      setVaultResumeSnippet(summary);
      await saveOnboardingCompleteLocal(vault.onboardingComplete);
      setOnboardingComplete(vault.onboardingComplete);
      broadcastAccountUpdated();
    } catch {
      /* ignore */
    }
  }, [mainaSessionToken, accountUsername]);

  return {
    jobData,
    pageUrl,
    activeTab,
    setActiveTab,
    summaryText,
    summaryLoading,
    summaryErr,
    runSummary,
    matchText,
    matchLoading,
    matchErr,
    runMatch,
    matchScore,
    matchAnalysis,
    matchBodyText,
    formDraft,
    formDraftRaw,
    applyPhase,
    draftApplyFromForm,
    fillApplyOnPage,
    messages,
    chatLoading,
    inputValue,
    setInputValue,
    globalErr,
    setGlobalErr,
    sendChat,
    abortActive,
    autoResizeTextarea,
    handleChatKeyDown,
    jobContextDisplay,
    anyLoading,
    chatEndRef,
    textareaRef,
    accountLoading,
    panelBootLoading,
    accountUsername,
    onboardingComplete,
    postLoginNeedsVault,
    connectGateError,
    signOutAccount,
    submitRegister,
    submitLogin,
    submitVaultRecovery,
    persistOnboardingWizard,
    completeOnboardingWizard,
    onboardingWizardBoot,
    mainaSessionToken,
    panelView,
    setPanelView,
    persistCandidateProfile,
    saveProfileBundle,
    refreshVaultFromSessionPassword,
  };
}
