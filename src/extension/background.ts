declare const __JOBSY_API_BASE_URL__: string;
declare const __JOBSY_WEB_APP_URL__: string;

import { base64ToArrayBuffer } from "./lib/base64-file-payload";
import { MSG } from "./lib/messages";

chrome.storage.session.setAccessLevel({
  accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
});

function mainaApiAbsoluteUrl(path: string): string {
  const raw =
    typeof __JOBSY_API_BASE_URL__ === "string" && __JOBSY_API_BASE_URL__.length > 0
      ? __JOBSY_API_BASE_URL__
      : __JOBSY_WEB_APP_URL__;
  const base = raw.replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p}`;
}
import {
  OPENROUTER_MODEL,
  OPENROUTER_URL,
  classifyOpenRouterError,
  iterateOpenRouterSse,
} from "./lib/openrouter-sse";
import { OPENROUTER_PORT_NAME } from "./lib/openrouter-via-background";

function broadcastAccountUpdatedToWellfoundTabs() {
  void chrome.tabs.query({}, (tabs) => {
    for (const t of tabs) {
      if (t.id == null) continue;
      const u = t.url ?? "";
      if (!u.includes("wellfound.com")) continue;
      chrome.tabs.sendMessage(t.id, { type: MSG.MAINA_ACCOUNT_UPDATED }).catch(() => {});
    }
  });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== OPENROUTER_PORT_NAME) return;
  const ac = new AbortController();
  port.onDisconnect.addListener(() => ac.abort());

  port.onMessage.addListener((msg: { type?: string; apiKey?: string; messages?: unknown }) => {
    if (msg?.type !== "start") return;
    const apiKey = typeof msg.apiKey === "string" ? msg.apiKey : "";
    const messages = msg.messages;
    if (!apiKey || !Array.isArray(messages)) {
      port.postMessage({ error: "Invalid request" });
      return;
    }

    void (async () => {
      try {
        const response = await fetch(OPENROUTER_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": chrome.runtime.getURL(""),
            "X-Title": "Jobsy",
          },
          body: JSON.stringify({
            model: OPENROUTER_MODEL,
            messages,
            stream: true,
            max_tokens: 2048,
          }),
          signal: ac.signal,
        });

        if (!response.ok) {
          const body = await response.text().catch(() => "");
          const err = classifyOpenRouterError(response.status, body);
          port.postMessage({ error: err.message });
          return;
        }

        const reader = response.body?.getReader();
        if (!reader) {
          port.postMessage({ error: "No response body" });
          return;
        }

        for await (const chunk of iterateOpenRouterSse(reader, ac.signal)) {
          if (ac.signal.aborted) break;
          port.postMessage({ content: chunk.content, done: chunk.done });
          if (chunk.done) break;
        }
      } catch (e) {
        if (!ac.signal.aborted) {
          port.postMessage({
            error: e instanceof Error ? e.message : "Stream failed",
          });
        }
      }
    })();
  });
});

let lastActiveTabId: number | undefined;

chrome.tabs.onActivated.addListener((info) => {
  lastActiveTabId = info.tabId;
});

function primeActiveTabFromBrowser() {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
    const t = tabs[0];
    if (t?.id != null) lastActiveTabId = t.id;
  });
}

chrome.runtime.onInstalled.addListener(() => {
  primeActiveTabFromBrowser();
});

chrome.runtime.onStartup.addListener(() => {
  primeActiveTabFromBrowser();
});

primeActiveTabFromBrowser();

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && changeInfo.url.includes("wellfound.com")) {
    chrome.tabs
      .sendMessage(tabId, { type: MSG.TAB_URL_CHANGED, url: changeInfo.url })
      .catch(() => {});
  }
});

function toggleInjectedSidebarForActiveTab() {
  const send = (tabId: number) => {
    chrome.tabs.sendMessage(tabId, { type: MSG.TOGGLE_INJECTED_SIDEBAR }).catch(() => {});
  };

  if (typeof lastActiveTabId === "number") {
    send(lastActiveTabId);
    return;
  }

  chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (tab?.id) send(tab.id);
  });
}

chrome.commands.onCommand.addListener((command) => {
  if (command !== "toggle-sidebar") return;
  toggleInjectedSidebarForActiveTab();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (typeof sender.tab?.id === "number") {
    lastActiveTabId = sender.tab.id;
  }

  if (message?.type === MSG.BROADCAST_ACCOUNT_UPDATED) {
    broadcastAccountUpdatedToWellfoundTabs();
    sendResponse({ ok: true });
    return true;
  }

  if (message?.type === MSG.MAINA_API_FILE_UPLOAD) {
    const path = typeof message.path === "string" ? message.path : "";
    const authBearer = typeof message.authBearer === "string" ? message.authBearer : undefined;
    const fileName = typeof message.fileName === "string" ? message.fileName : "upload.bin";
    const mimeType = typeof message.mimeType === "string" ? message.mimeType : "application/octet-stream";
    const fileBase64 = typeof message.fileBase64 === "string" ? message.fileBase64 : "";
    const legacyBuffer = message.arrayBuffer;

    void (async () => {
      try {
        if (!path.startsWith("/")) {
          sendResponse({ ok: false, status: 0, error: "Invalid API path" });
          return;
        }
        let arrayBuffer: ArrayBuffer | null = null;
        if (fileBase64.length > 0) {
          try {
            arrayBuffer = base64ToArrayBuffer(fileBase64);
          } catch {
            sendResponse({ ok: false, status: 0, error: "Invalid file payload (decode failed)" });
            return;
          }
        } else if (legacyBuffer instanceof ArrayBuffer) {
          arrayBuffer = legacyBuffer;
        }
        if (!arrayBuffer || arrayBuffer.byteLength === 0) {
          sendResponse({ ok: false, status: 0, error: "Invalid file payload" });
          return;
        }
        const blob = new Blob([arrayBuffer], { type: mimeType });
        const formData = new FormData();
        formData.append("file", blob, fileName);
        const headers: Record<string, string> = {};
        if (authBearer) headers.Authorization = `Bearer ${authBearer}`;
        const res = await fetch(mainaApiAbsoluteUrl(path), {
          method: "POST",
          headers,
          body: formData,
        });
        const text = await res.text();
        let json: unknown;
        try {
          json = text ? JSON.parse(text) : undefined;
        } catch {
          json = undefined;
        }
        sendResponse({
          ok: res.ok,
          status: res.status,
          json,
          text: json === undefined && text ? text : undefined,
        });
      } catch (e) {
        const base = mainaApiAbsoluteUrl(path);
        const msg = e instanceof Error ? e.message : "Network error";
        const hint =
          /failed to fetch|networkerror|load failed/i.test(msg) || msg === "Network error"
            ? ` ${base} — is the Jobsy API running and does the extension point to the same URL?`
            : "";
        sendResponse({
          ok: false,
          status: 0,
          error: `${msg}${hint}`,
        });
      }
    })();
    return true;
  }

  if (message?.type === MSG.MAINA_API_REQUEST) {
    const path = typeof message.path === "string" ? message.path : "";
    const method = typeof message.method === "string" ? message.method : "GET";
    const authBearer = typeof message.authBearer === "string" ? message.authBearer : undefined;
    const body = message.body as unknown;

    void (async () => {
      try {
        if (!path.startsWith("/")) {
          sendResponse({ ok: false, status: 0, error: "Invalid API path" });
          return;
        }
        const headers: Record<string, string> = {};
        if (body !== undefined && body !== null) {
          headers["Content-Type"] = "application/json";
        }
        if (authBearer) {
          headers.Authorization = `Bearer ${authBearer}`;
        }
        const res = await fetch(mainaApiAbsoluteUrl(path), {
          method,
          headers,
          body:
            body !== undefined && body !== null ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json: unknown;
        try {
          json = text ? JSON.parse(text) : undefined;
        } catch {
          json = undefined;
        }
        sendResponse({
          ok: res.ok,
          status: res.status,
          json,
          text: json === undefined && text ? text : undefined,
        });
      } catch (e) {
        const base = mainaApiAbsoluteUrl(path);
        const msg = e instanceof Error ? e.message : "Network error";
        const hint =
          /failed to fetch|networkerror|load failed/i.test(msg) || msg === "Network error"
            ? ` ${base} — is the Jobsy API running and does the extension point to the same URL?`
            : "";
        sendResponse({
          ok: false,
          status: 0,
          error: `${msg}${hint}`,
        });
      }
    })();
    return true;
  }

  if (message?.type === MSG.OPENROUTER_TEST && typeof message.apiKey === "string") {
    void (async () => {
      try {
        const response = await fetch(OPENROUTER_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${message.apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": chrome.runtime.getURL(""),
            "X-Title": "Jobsy",
          },
          body: JSON.stringify({
            model: OPENROUTER_MODEL,
            messages: [{ role: "user", content: "Say ok" }],
            max_tokens: 5,
          }),
        });
        if (!response.ok) {
          const body = await response.text().catch(() => "");
          const err = classifyOpenRouterError(response.status, body);
          sendResponse({ ok: false, message: err.message });
          return;
        }
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({
          ok: false,
          message: e instanceof Error ? e.message : "Request failed",
        });
      }
    })();
    return true;
  }

  if (message?.type === MSG.GET_JOB_DATA) {
    void (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (!tab?.id) {
          sendResponse({ type: MSG.JOB_DATA_RESULT, data: null });
          return;
        }
        const response = await chrome.tabs.sendMessage(tab.id, { type: MSG.GET_JOB_DATA });
        sendResponse(response);
      } catch {
        sendResponse({ type: MSG.JOB_DATA_RESULT, data: null });
      }
    })();
    return true;
  }

  if (message?.type === MSG.EXTRACT_APPLY_FIELDS) {
    void (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (!tab?.id) {
          sendResponse({
            ok: false,
            fields: [],
            message: "No active tab.",
          });
          return;
        }
        const response = await chrome.tabs.sendMessage(tab.id, {
          type: MSG.EXTRACT_APPLY_FIELDS,
        });
        sendResponse(response);
      } catch {
        sendResponse({
          ok: false,
          fields: [],
          message: "Could not read the page. Refresh and try again.",
        });
      }
    })();
    return true;
  }

  if (message?.type === MSG.FILL_APPLY_FIELDS) {
    void (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (!tab?.id) {
          sendResponse({ ok: false, message: "No active tab." });
          return;
        }
        const answers = Array.isArray(message.answers) ? message.answers : [];
        const response = await chrome.tabs.sendMessage(tab.id, {
          type: MSG.FILL_APPLY_FIELDS,
          answers,
        });
        sendResponse(response);
      } catch {
        sendResponse({ ok: false, message: "Could not fill the page. Refresh and try again." });
      }
    })();
    return true;
  }

  if (message?.type === MSG.OPEN_WEB_TAB && typeof message.url === "string") {
    try {
      chrome.tabs.create({ url: message.url });
      sendResponse({ ok: true });
    } catch {
      sendResponse({ ok: false });
    }
    return true;
  }
});
