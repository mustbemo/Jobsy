const OPEN_SIDE_PANEL_MESSAGE = "OPEN_SIDE_PANEL";
const TOGGLE_SIDE_PANEL_MESSAGE = "TOGGLE_SIDE_PANEL";
const GET_SIDE_PANEL_STATE_MESSAGE = "GET_SIDE_PANEL_STATE";
const CLICK_LEARN_MORE_MESSAGE = "CLICK_LEARN_MORE";
const SIDE_PANEL_CONTEXT_UPDATED = "SIDE_PANEL_CONTEXT_UPDATED";
const SIDE_PANEL_STATE_UPDATED = "SIDE_PANEL_STATE_UPDATED";
const CONTEXT_KEY = "helloWidgetCurrentSite";

type SidePanelContext = {
  host: string;
  title: string;
  updatedAt: string;
  url: string;
};

type LearnMoreClickResponse = {
  href?: string;
  message: string;
  ok: boolean;
};

const normalizeUrl = (value: unknown): string =>
  typeof value === "string" && value.trim() ? value : "";

const deriveHost = (url: string): string => {
  if (!url) {
    return "Unknown site";
  }

  try {
    return new URL(url).host;
  } catch {
    return "Unknown site";
  }
};

const toContext = (
  payload: Record<string, unknown> | undefined,
): SidePanelContext => {
  const url = normalizeUrl(payload?.url);
  const title = normalizeUrl(payload?.title);
  const hostFromPayload = normalizeUrl(payload?.host);
  const host = hostFromPayload || deriveHost(url);

  return {
    host,
    title: title || host,
    updatedAt: new Date().toISOString(),
    url: url || "Unknown URL",
  };
};

const openTabIds = new Set<number>();
const openWindowIds = new Set<number>();

const markPanelOpened = (tabId?: number, windowId?: number) => {
  if (typeof tabId === "number") {
    openTabIds.add(tabId);
  }
  if (typeof windowId === "number") {
    openWindowIds.add(windowId);
  }
};

const markPanelClosed = (tabId?: number, windowId?: number) => {
  if (typeof tabId === "number") {
    openTabIds.delete(tabId);
  }
  if (typeof windowId === "number") {
    openWindowIds.delete(windowId);
  }
};

const isPanelOpen = (tabId?: number, windowId?: number) => {
  if (typeof tabId === "number" && openTabIds.has(tabId)) {
    return true;
  }
  if (typeof windowId === "number" && openWindowIds.has(windowId)) {
    return true;
  }
  return false;
};

const notifySidePanelState = async (open: boolean, tabId?: number) => {
  if (typeof tabId !== "number") {
    return;
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      open,
      type: SIDE_PANEL_STATE_UPDATED,
    });
  } catch {
    // Tab may not have an extension content script (restricted pages, etc).
  }
};

if ("onOpened" in chrome.sidePanel && chrome.sidePanel.onOpened) {
  chrome.sidePanel.onOpened.addListener((info) => {
    markPanelOpened(info.tabId, info.windowId);
    void notifySidePanelState(true, info.tabId);
  });
}

if ("onClosed" in chrome.sidePanel && chrome.sidePanel.onClosed) {
  chrome.sidePanel.onClosed.addListener((info) => {
    markPanelClosed(info.tabId, info.windowId);
    void notifySidePanelState(false, info.tabId);
  });
}

const publishContext = async (context: SidePanelContext) => {
  await chrome.storage.session.set({ [CONTEXT_KEY]: context });

  try {
    await chrome.runtime.sendMessage({
      payload: context,
      type: SIDE_PANEL_CONTEXT_UPDATED,
    });
  } catch {
    // Side panel listener may not be attached yet; storage already has context.
  }
};

const closeSidePanel = async (tabId?: number, windowId?: number) => {
  const sidePanelWithClose = chrome.sidePanel as typeof chrome.sidePanel & {
    close?: (options: { tabId?: number; windowId?: number }) => Promise<void>;
  };

  if (typeof sidePanelWithClose.close !== "function") {
    throw new Error("Side panel close is not supported in this Chrome version.");
  }

  if (windowId !== undefined) {
    try {
      await sidePanelWithClose.close({ windowId });
      markPanelClosed(tabId, windowId);
      return;
    } catch {
      // Fall back to tab close when the panel is tab-specific.
    }
  }

  if (tabId !== undefined) {
    await sidePanelWithClose.close({ tabId });
    markPanelClosed(tabId, windowId);
    return;
  }

  throw new Error("Missing tab/window context for side panel close.");
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === CLICK_LEARN_MORE_MESSAGE) {
    void (async () => {
      const tabs = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });

      const activeTab = tabs[0];
      const tabId = activeTab?.id;
      if (tabId === undefined) {
        sendResponse({
          message: "Could not find an active tab to click the link.",
          ok: false,
        } satisfies LearnMoreClickResponse);
        return;
      }

      const response = (await chrome.tabs.sendMessage(tabId, {
        type: CLICK_LEARN_MORE_MESSAGE,
      })) as LearnMoreClickResponse | undefined;

      if (!response) {
        sendResponse({
          message: "No response from page script.",
          ok: false,
        } satisfies LearnMoreClickResponse);
        return;
      }

      sendResponse(response);
    })().catch((error: unknown) => {
      console.error("Hello Widget: failed to click Learn more", error);
      sendResponse({
        message: "Could not click Learn more on this tab.",
        ok: false,
      } satisfies LearnMoreClickResponse);
    });

    return true;
  }

  if (
    message?.type !== OPEN_SIDE_PANEL_MESSAGE &&
    message?.type !== TOGGLE_SIDE_PANEL_MESSAGE &&
    message?.type !== GET_SIDE_PANEL_STATE_MESSAGE
  ) {
    return;
  }

  const tabId = sender.tab?.id;
  const windowId = sender.tab?.windowId;
  if (tabId === undefined && windowId === undefined) {
    sendResponse({ ok: false });
    return;
  }

  if (message.type === GET_SIDE_PANEL_STATE_MESSAGE) {
    sendResponse({ ok: true, open: isPanelOpen(tabId, windowId) });
    return;
  }

  const context = toContext(
    message?.payload && typeof message.payload === "object"
      ? (message.payload as Record<string, unknown>)
      : undefined,
  );

  if (message.type === TOGGLE_SIDE_PANEL_MESSAGE) {
    const isOpenInWindow =
      windowId !== undefined && openWindowIds.has(windowId);
    const isOpenInTab = tabId !== undefined && openTabIds.has(tabId);

    if (isOpenInWindow || isOpenInTab) {
      void (async () => {
        await closeSidePanel(tabId, windowId);
        await notifySidePanelState(false, tabId);
        sendResponse({ action: "closed", ok: true });
      })().catch((error: unknown) => {
        console.error("Hello Widget: failed to close side panel", error);
        sendResponse({ ok: false });
      });
      return true;
    }
  }

  // Must be called immediately in the user-gesture flow.
  const openPanelPromise =
    tabId !== undefined
      ? chrome.sidePanel.open({ tabId })
      : chrome.sidePanel.open({ windowId: windowId as number });

  void (async () => {
    await openPanelPromise;
    markPanelOpened(tabId, windowId);
    await publishContext(context);
    await notifySidePanelState(true, tabId);
    sendResponse({ action: "opened", ok: true });
  })().catch((error: unknown) => {
    console.error("Hello Widget: failed to open side panel", error);
    sendResponse({ ok: false });
  });

  return true;
});
