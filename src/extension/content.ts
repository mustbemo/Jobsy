import { MSG } from "./lib/messages";
import type { PanelStateChangedMessage } from "./lib/messages";
import { extractJobData, isWellfoundJobPage } from "./lib/extractor";

const WIDGET_ID = "maina-fab-root";

if (!document.getElementById(WIDGET_ID)) {
  const host = document.createElement("div");
  host.id = WIDGET_ID;
  host.style.position = "fixed";
  host.style.bottom = "20px";
  host.style.right = "20px";
  host.style.zIndex = "2147483647";

  const shadowRoot = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    .maina-fab {
      display: flex;
      align-items: center;
      justify-content: center;
      border: none;
      cursor: pointer;
      border-radius: 9999px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1;
    }
    .maina-fab:hover {
      transform: scale(1.08);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
    }
    .maina-fab:active {
      transform: scale(0.95);
    }
    .maina-fab--open {
      width: 56px;
      height: 56px;
      background: #F97316;
      color: #ffffff;
      font-size: 22px;
      font-weight: 700;
    }
    .maina-fab--close {
      width: 72px;
      height: 40px;
      background: #ef4444;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
    }
    .maina-badge {
      position: absolute;
      top: -4px;
      right: -4px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 2px solid #ffffff;
    }
    .maina-badge--detected { background: #22c55e; }
    .maina-badge--none { background: #94a3b8; }
    .maina-wrap {
      position: relative;
      display: inline-flex;
    }
  `;
  shadowRoot.appendChild(style);

  const wrap = document.createElement("div");
  wrap.className = "maina-wrap";

  const button = document.createElement("button");
  button.type = "button";

  const badge = document.createElement("span");
  badge.className = "maina-badge";

  let panelOpen = false;
  let isJobPage = isWellfoundJobPage();

  function render() {
    if (panelOpen) {
      button.className = "maina-fab maina-fab--close";
      button.textContent = "Close";
      button.ariaLabel = "Close Maina sidebar";
      button.title = "Close sidebar (Option+Shift+M)";
    } else {
      button.className = "maina-fab maina-fab--open";
      button.textContent = "M";
      button.ariaLabel = "Open Maina sidebar";
      button.title = "Open Maina (Option+Shift+M)";
    }
    badge.className = `maina-badge ${isJobPage ? "maina-badge--detected" : "maina-badge--none"}`;
  }

  function setPanelState(open: boolean) {
    panelOpen = open;
    render();
  }

  function getPayload() {
    return {
      host: window.location.host,
      title: document.title,
      url: window.location.href,
    };
  }

  function togglePanel() {
    chrome.runtime
      .sendMessage({ type: MSG.TOGGLE_PANEL, payload: getPayload() })
      .then((response) => {
        if (response?.action === "opened") setPanelState(true);
        else if (response?.action === "closed") setPanelState(false);
      })
      .catch((err) => console.error("Maina: toggle failed", err));
  }

  button.addEventListener("click", togglePanel);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === MSG.PANEL_STATE_CHANGED) {
      const msg = message as PanelStateChangedMessage;
      setPanelState(msg.open);
      return;
    }

    if (message?.type === MSG.GET_JOB_DATA) {
      // Re-evaluate in case of SPA navigation
      isJobPage = isWellfoundJobPage();
      render();
      const data = extractJobData();
      sendResponse({ type: MSG.JOB_DATA_RESULT, data });
      return;
    }
  });

  chrome.runtime
    .sendMessage({ type: MSG.GET_PANEL_STATE })
    .then((response) => {
      if (response?.ok && typeof response.open === "boolean") {
        setPanelState(response.open);
      }
    })
    .catch(() => {});

  render();
  wrap.appendChild(button);
  wrap.appendChild(badge);
  shadowRoot.appendChild(wrap);
  document.documentElement.appendChild(host);
}
