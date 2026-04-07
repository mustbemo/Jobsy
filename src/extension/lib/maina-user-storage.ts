const SESSION = "maina_ext_session_token";
const USERNAME = "maina_ext_username";
const OPENROUTER = "maina_ext_openrouter_key";
const ONBOARDING = "maina_ext_onboarding_done";

/** chrome.storage.session — survives refresh & new tabs; cleared when browser exits */
const SESSION_VAULT = "maina_ext_vault_unlock";

type SessionVaultPayload = {
  usernameNorm: string;
  password: string;
};

export type MainaUserSnapshot = {
  sessionToken: string | null;
  username: string | null;
  openRouterKey: string | null;
  onboardingComplete: boolean;
};

function getLocal<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get(key, (items) => {
        void chrome.runtime.lastError;
        resolve(items[key] as T | undefined);
      });
    } catch {
      resolve(undefined);
    }
  });
}

function setLocal(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set(items, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });
}

export async function loadMainaUserSnapshot(): Promise<MainaUserSnapshot> {
  const [sessionToken, username, openRouterKey, onboardingDone] = await Promise.all([
    getLocal<string>(SESSION),
    getLocal<string>(USERNAME),
    getLocal<string>(OPENROUTER),
    getLocal<boolean>(ONBOARDING),
  ]);
  return {
    sessionToken: sessionToken?.trim() ? sessionToken : null,
    username: username?.trim() ? username : null,
    openRouterKey: openRouterKey?.trim() ? openRouterKey : null,
    onboardingComplete: Boolean(onboardingDone),
  };
}

export async function saveMainaSession(token: string, username: string): Promise<void> {
  await setLocal({ [SESSION]: token, [USERNAME]: username });
}

export async function saveOpenRouterKeyLocal(key: string): Promise<void> {
  await setLocal({ [OPENROUTER]: key });
}

export async function saveOnboardingCompleteLocal(done: boolean): Promise<void> {
  await setLocal({ [ONBOARDING]: done });
}

export async function clearMainaUserStorage(): Promise<void> {
  await clearVaultPasswordSession();
  await new Promise<void>((resolve) => {
    try {
      chrome.storage.local.remove([SESSION, USERNAME, OPENROUTER, ONBOARDING], () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });
}

function normUser(u: string) {
  return u.trim().toLowerCase();
}

/** Keeps vault password for the browser session only (not disk-persisted across browser restarts). */
export async function saveVaultPasswordSession(username: string, password: string): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      const payload: SessionVaultPayload = {
        usernameNorm: normUser(username),
        password,
      };
      chrome.storage.session.set({ [SESSION_VAULT]: payload }, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });
}

export async function loadVaultPasswordForSession(username: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      chrome.storage.session.get(SESSION_VAULT, (items) => {
        void chrome.runtime.lastError;
        const v = items[SESSION_VAULT] as SessionVaultPayload | undefined;
        if (!v?.password || !v.usernameNorm) {
          resolve(null);
          return;
        }
        if (v.usernameNorm !== normUser(username)) {
          resolve(null);
          return;
        }
        resolve(v.password);
      });
    } catch {
      resolve(null);
    }
  });
}

export async function clearVaultPasswordSession(): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      chrome.storage.session.remove(SESSION_VAULT, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });
}
