import { MSG } from "./lib/messages";

const openTabIds = new Set<number>();
const openWindowIds = new Set<number>();

function markOpened(tabId?: number, windowId?: number) {
  if (typeof tabId === "number") openTabIds.add(tabId);
  if (typeof windowId === "number") openWindowIds.add(windowId);
}

function markClosed(tabId?: number, windowId?: number) {
  if (typeof tabId === "number") openTabIds.delete(tabId);
  if (typeof windowId === "number") openWindowIds.delete(windowId);
}

function isPanelOpen(tabId?: number, windowId?: number): boolean {
  return (
    (typeof tabId === "number" && openTabIds.has(tabId)) ||
    (typeof windowId === "number" && openWindowIds.has(windowId))
  );
}

async function notifyContentScript(open: boolean, tabId?: number) {
  if (typeof tabId !== "number") return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: MSG.PANEL_STATE_CHANGED, open });
  } catch {
    // tab may not have content script
  }
}

if ("onOpened" in chrome.sidePanel && chrome.sidePanel.onOpened) {
  chrome.sidePanel.onOpened.addListener((info) => {
    markOpened(info.tabId, info.windowId);
    void notifyContentScript(true, info.tabId);
  });
}

if ("onClosed" in chrome.sidePanel && chrome.sidePanel.onClosed) {
  chrome.sidePanel.onClosed.addListener((info) => {
    markClosed(info.tabId, info.windowId);
    void notifyContentScript(false, info.tabId);
  });
}

async function closeSidePanel(tabId?: number, windowId?: number) {
  const sp = chrome.sidePanel as typeof chrome.sidePanel & {
    close?: (opts: { tabId?: number; windowId?: number }) => Promise<void>;
  };

  if (typeof sp.close !== "function") {
    throw new Error("Side panel close not supported");
  }

  if (windowId !== undefined) {
    try {
      await sp.close({ windowId });
      markClosed(tabId, windowId);
      return;
    } catch {
      // fall back to tab close
    }
  }

  if (tabId !== undefined) {
    await sp.close({ tabId });
    markClosed(tabId, windowId);
    return;
  }

  throw new Error("No tab/window context for close");
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && changeInfo.url.includes("wellfound.com")) {
    chrome.runtime
      .sendMessage({ type: MSG.TAB_URL_CHANGED, url: changeInfo.url })
      .catch(() => {});
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-sidebar") return;

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) return;

  const tabId = tab.id;
  const windowId = tab.windowId;

  if (isPanelOpen(tabId, windowId)) {
    try {
      await closeSidePanel(tabId, windowId);
      await notifyContentScript(false, tabId);
    } catch (err) {
      console.error("Maina: close failed", err);
    }
  } else {
    try {
      await chrome.sidePanel.open({ tabId });
      markOpened(tabId, windowId);
      await notifyContentScript(true, tabId);
    } catch (err) {
      console.error("Maina: open failed", err);
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;
  const windowId = sender.tab?.windowId;

  if (message?.type === MSG.GET_PANEL_STATE) {
    sendResponse({ ok: true, open: isPanelOpen(tabId, windowId) });
    return;
  }

  if (message?.type === MSG.TOGGLE_PANEL) {
    if (tabId === undefined && windowId === undefined) {
      sendResponse({ ok: false });
      return;
    }

    const isOpen =
      (windowId !== undefined && openWindowIds.has(windowId)) ||
      (tabId !== undefined && openTabIds.has(tabId));

    if (isOpen) {
      void (async () => {
        try {
          await closeSidePanel(tabId, windowId);
          await notifyContentScript(false, tabId);
          sendResponse({ action: "closed", ok: true });
        } catch {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    const openPromise =
      tabId !== undefined
        ? chrome.sidePanel.open({ tabId })
        : chrome.sidePanel.open({ windowId: windowId as number });

    void (async () => {
      try {
        await openPromise;
        markOpened(tabId, windowId);
        await notifyContentScript(true, tabId);
        sendResponse({ action: "opened", ok: true });
      } catch {
        sendResponse({ ok: false });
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
});
