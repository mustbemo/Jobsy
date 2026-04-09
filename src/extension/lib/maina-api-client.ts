import { fileToBase64DataUrlPayload } from "./base64-file-payload";
import { isExtensionContextValid, mapExtensionRuntimeUnknown } from "./extension-context";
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
  if (!isExtensionContextValid()) {
    return Promise.reject(
      new Error(mapExtensionRuntimeUnknown(new Error("Extension context invalidated."))),
    );
  }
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
            reject(new Error(mapExtensionRuntimeUnknown(chrome.runtime.lastError.message)));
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
    } catch (e: unknown) {
      reject(new Error(mapExtensionRuntimeUnknown(e)));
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

export async function mainaApiUpdateCredentials(
  token: string,
  body: {
    currentPassword: string;
    newUsername?: string;
    newPassword?: string;
  },
): Promise<{ username: string }> {
  const res = await mainaApiBridge("/api/extension/v1/me/credentials", "PUT", body, token);
  const data = asJson<{ error?: string; username?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? "Could not update account");
  if (!data.username) throw new Error("Invalid server response");
  return { username: data.username };
}

export async function mainaApiUploadResume(
  token: string,
  file: File,
): Promise<{ fileUrl: string; fileName: string; key: string }> {
  if (!isExtensionContextValid()) {
    throw new Error(mapExtensionRuntimeUnknown(new Error("Extension context invalidated.")));
  }
  const fileBase64 = await fileToBase64DataUrlPayload(file);
  const res = await new Promise<ApiBridgeResponse>((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(
        {
          type: MSG.MAINA_API_FILE_UPLOAD,
          path: "/api/extension/v1/resume/upload",
          authBearer: token,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileBase64,
        },
        (r: ApiBridgeResponse) => {
          if (chrome.runtime.lastError) {
            reject(new Error(mapExtensionRuntimeUnknown(chrome.runtime.lastError.message)));
            return;
          }
          if (!r) {
            reject(new Error("No response from extension"));
            return;
          }
          if (r.status === 0 && r.error) {
            reject(new Error(r.error));
            return;
          }
          resolve(r);
        },
      );
    } catch (e: unknown) {
      reject(new Error(mapExtensionRuntimeUnknown(e)));
    }
  });

  const data = asJson<{
    error?: string;
    fileUrl?: string;
    fileName?: string;
    key?: string;
  }>(res);
  if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status})`);
  if (!data.fileUrl || !data.key) throw new Error("Invalid upload response");
  return {
    fileUrl: data.fileUrl,
    fileName: data.fileName ?? file.name,
    key: data.key,
  };
}

type ExtractedResumePayload = Record<string, unknown>;

export async function mainaApiExtractResume(
  token: string,
  fileUrl: string,
  fileName: string,
): Promise<{ extracted: ExtractedResumePayload }> {
  const res = await mainaApiBridge(
    "/api/extension/v1/resume/extract",
    "POST",
    { fileUrl, fileName },
    token,
  );
  const data = asJson<{ error?: string; extracted?: ExtractedResumePayload }>(res);
  if (!res.ok) throw new Error(data.error ?? `Extraction failed (${res.status})`);
  if (!data.extracted || typeof data.extracted !== "object") {
    throw new Error("Invalid extraction response");
  }
  return { extracted: data.extracted };
}

export async function mainaApiDeleteResume(token: string, key: string): Promise<void> {
  const res = await mainaApiBridge(
    "/api/extension/v1/resume/delete",
    "POST",
    { key },
    token,
  );
  const data = asJson<{ error?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? `Delete failed (${res.status})`);
}
