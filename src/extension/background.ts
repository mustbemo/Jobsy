import { MSG } from "./lib/messages";

/** Last focused tab (keyboard shortcut). */
let lastActiveTabId: number | undefined;
let lastActiveWindowId: number | undefined;

chrome.tabs.onActivated.addListener((info) => {
  lastActiveTabId = info.tabId;
  lastActiveWindowId = info.windowId;
});

function primeActiveTabFromBrowser() {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
    const t = tabs[0];
    if (t?.id != null) {
      lastActiveTabId = t.id;
      lastActiveWindowId = t.windowId;
    }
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
  if (typeof sender.tab?.id === "number" && typeof sender.tab?.windowId === "number") {
    lastActiveTabId = sender.tab.id;
    lastActiveWindowId = sender.tab.windowId;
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
});
