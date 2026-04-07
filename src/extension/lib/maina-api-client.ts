import { MSG } from "./messages";

type ApiBridgeResponse = {
  ok: boolean;
  status: number;
  json?: unknown;
  text?: string;
  error?: string;
};

function mainaApiBridge(
  path: string,
  method: string,
  body?: unknown,
  authBearer?: string,
): Promise<ApiBridgeResponse> {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(
        {
          type: MSG.MAINA_API_REQUEST,
          path,
          method,
          body,
          authBearer,
        },
        (res: ApiBridgeResponse) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (!res) {
            reject(new Error("No response from extension"));
            return;
          }
          if (res.status === 0 && res.error) {
            reject(new Error(res.error));
            return;
          }
          resolve(res);
        },
      );
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

function asJson<T extends Record<string, unknown>>(res: ApiBridgeResponse): T {
  if (res.json !== undefined && res.json !== null && typeof res.json === "object") {
    return res.json as T;
  }
  return {} as T;
}

export async function mainaApiRegister(username: string, password: string): Promise<{
  token: string;
  username: string;
  expiresAt: string;
}> {
  const res = await mainaApiBridge("/api/extension/v1/register", "POST", { username, password });
  const data = asJson<{
    error?: string;
    token?: string;
    username?: string;
    expiresAt?: string;
  }>(res);
  if (!res.ok) throw new Error(data.error ?? `Registration failed (${res.status})`);
  if (!data.token || !data.username) throw new Error("Invalid server response");
  return { token: data.token, username: data.username, expiresAt: data.expiresAt ?? "" };
}

export async function mainaApiLogin(username: string, password: string): Promise<{
  token: string;
  username: string;
  expiresAt: string;
}> {
  const res = await mainaApiBridge("/api/extension/v1/login", "POST", { username, password });
  const data = asJson<{
    error?: string;
    token?: string;
    username?: string;
    expiresAt?: string;
  }>(res);
  if (!res.ok) throw new Error(data.error ?? `Login failed (${res.status})`);
  if (!data.token || !data.username) throw new Error("Invalid server response");
  return { token: data.token, username: data.username, expiresAt: data.expiresAt ?? "" };
}

export async function mainaApiLogout(token: string): Promise<void> {
  const res = await mainaApiBridge("/api/extension/v1/logout", "POST", undefined, token);
  if (!res.ok && res.status !== 401) {
    const data = asJson<{ error?: string }>(res);
    throw new Error(data.error ?? "Logout failed");
  }
}

export async function mainaApiGetVault(token: string): Promise<{
  encryptedPayload: string | null;
}> {
  const res = await mainaApiBridge("/api/extension/v1/me/data", "GET", undefined, token);
  const data = asJson<{ error?: string; encryptedPayload?: string | null }>(res);
  if (!res.ok) throw new Error(data.error ?? "Could not load saved data");
  return { encryptedPayload: data.encryptedPayload ?? null };
}

export async function mainaApiPutVault(token: string, encryptedPayload: string): Promise<void> {
  const res = await mainaApiBridge(
    "/api/extension/v1/me/data",
    "PUT",
    { encryptedPayload },
    token,
  );
  const data = asJson<{ error?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? "Could not save data");
}
