import { createRoot, type Root } from "react-dom/client";
import { MainaChatPanel } from "./panel-ui";
import { MSG } from "./lib/messages";
import {
  extractApplyFormFields,
  extractJobData,
  fillApplyFormFields,
  isWellfoundJobPage,
} from "./lib/extractor";
import panelCssRaw from "./sidepanel.css";

const INIT_ATTR = "data-maina-extension";
const FAB_HOST_ID = "maina-fab-root";
const SIDEBAR_HOST_ID = "maina-sidebar-host";
const SIDEBAR_WIDTH = "min(420px, 100vw)";
/** Below this viewport width the sidebar overlays the page (no inset), so content is not squeezed to zero. */
const INSET_MIN_VIEWPORT = 540;
const SIDEBAR_MAX_PX = 420;
const LAYOUT_TRANSITION = "0.28s cubic-bezier(0.4, 0, 0.2, 1)";
/** Persist open/closed across navigations and reloads on Wellfound. */
const STORAGE_INJECTED_SIDEBAR_OPEN = "mainaInjectedSidebarOpen";

function effectiveSidebarReservedPx(): number {
  if (window.innerWidth < INSET_MIN_VIEWPORT) return 0;
  return Math.min(SIDEBAR_MAX_PX, window.innerWidth);
}

function adaptPanelCssForShadow(css: string): string {
  return css.replace(/^:root\b/gm, ":host").replace(/^body\s*\{/m, ":host {");
}

/** Marks nodes we patched so we can remove inline !important rules when the sidebar closes. */
const MAINA_LAYER_MARK = "data-maina-layer-keys";

type WellfoundJobsRoute = "path" | "list" | "other";

/**
 * `/jobs/3532973-…` → centered ReactModal job view.
 * `?job_listing_slug=` → listing slide-in drawer (also ReactModal on Wellfound).
 */
function getWellfoundJobsRoute(): WellfoundJobsRoute {
  const { pathname, search } = window.location;
  if (/\/jobs\/\d+-/.test(pathname)) return "path";
  if (new URLSearchParams(search).has("job_listing_slug")) return "list";
  return "other";
}

function syncWellfoundJobsRouteAttr(): void {
  document.documentElement.setAttribute("data-maina-wf-route", getWellfoundJobsRoute());
}

function installWellfoundJobsRouteSync(onRouteChange: () => void): void {
  syncWellfoundJobsRouteAttr();
  window.addEventListener("popstate", () => {
    syncWellfoundJobsRouteAttr();
    onRouteChange();
  });

  const { pushState, replaceState } = history;
  history.pushState = function (...args: Parameters<History["pushState"]>) {
    const ret = pushState.apply(history, args);
    queueMicrotask(() => {
      syncWellfoundJobsRouteAttr();
      onRouteChange();
    });
    return ret;
  };
  history.replaceState = function (...args: Parameters<History["replaceState"]>) {
    const ret = replaceState.apply(history, args);
    queueMicrotask(() => {
      syncWellfoundJobsRouteAttr();
      onRouteChange();
    });
    return ret;
  };
}

function clearMainaLayerPatches(): void {
  document.querySelectorAll(`[${MAINA_LAYER_MARK}]`).forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    const raw = node.getAttribute(MAINA_LAYER_MARK);
    if (!raw) return;
    for (const key of raw.split(",")) {
      if (key) node.style.removeProperty(key);
    }
    node.removeAttribute(MAINA_LAYER_MARK);
  });
}

function patchMainaLayerStyles(el: HTMLElement, styles: Record<string, string>): void {
  const keys = Object.keys(styles);
  for (const [k, v] of Object.entries(styles)) {
    el.style.setProperty(k, v, "important");
  }
  el.setAttribute(MAINA_LAYER_MARK, keys.join(","));
}

function isMainaChrome(el: HTMLElement): boolean {
  return el.id === SIDEBAR_HOST_ID || el.id === FAB_HOST_ID;
}

/** Center fixed dialogs in the visible strip left of the sidebar (`r` = e.g. `420px`). */
function patchPathJobViewportCenteredDialog(el: HTMLElement, r: string): void {
  patchMainaLayerStyles(el, {
    position: "fixed",
    top: "50%",
    left: `calc((100vw - ${r}) / 2)`,
    right: "auto",
    bottom: "auto",
    margin: "0",
    transform: "translate(-50%, -50%)",
    width: "auto",
    "max-width": `calc(100vw - ${r} - 2rem)`,
    "max-height": "calc(100vh - 2rem)",
    "overflow-y": "auto",
    "box-sizing": "border-box",
  });
}

/**
 * Wellfound uses `position:fixed` + CSS modules with high specificity. Injected styles lose.
 * We set inline `!important` on matching nodes whenever the sidebar reserves space.
 */
function syncMainaPageLayers(reservedPx: number): void {
  clearMainaLayerPatches();
  if (reservedPx <= 0) return;

  const r = `${reservedPx}px`;
  const route = getWellfoundJobsRoute();

  const genericOverlays = [
    "[data-radix-dialog-overlay]",
    "[data-radix-alert-dialog-overlay]",
    "[data-radix-sheet-overlay]",
    "[data-vaul-overlay]",
    "[data-reach-dialog-overlay]",
  ].join(", ");

  document.querySelectorAll(genericOverlays).forEach((node) => {
    if (!(node instanceof HTMLElement) || isMainaChrome(node)) return;
    patchMainaLayerStyles(node, {
      position: "fixed",
      top: "0",
      bottom: "0",
      left: "0",
      right: r,
      width: "auto",
    });
  });

  document.querySelectorAll(".ReactModal__Overlay").forEach((node) => {
    if (!(node instanceof HTMLElement) || isMainaChrome(node)) return;
    const base: Record<string, string> = {
      position: "fixed",
      top: "0",
      bottom: "0",
      left: "0",
      right: r,
      width: "auto",
      "box-sizing": "border-box",
    };
    if (route === "path") {
      // Content uses fixed + translate centering (see below); overlay is backdrop only.
      Object.assign(base, {
        "overflow-y": "auto",
      });
    } else if (route === "list") {
      Object.assign(base, {
        display: "flex",
        "flex-direction": "row",
        "justify-content": "flex-end",
        "align-items": "stretch",
        padding: "0",
        overflow: "hidden",
      });
    }
    patchMainaLayerStyles(node, base);
  });

  if (route === "path" || route === "list") {
    document.querySelectorAll(".ReactModal__Overlay .ReactModal__Content[role='dialog']").forEach((node) => {
      if (!(node instanceof HTMLElement) || isMainaChrome(node)) return;
      if (route === "path") {
        // Fixed viewport center works for Apply and other flows even with wrapper divs inside the overlay.
        patchPathJobViewportCenteredDialog(node, r);
      } else {
        // List-route drawer: do not force transform:none — Wellfound/Vaul use translate for the slide-in.
        patchMainaLayerStyles(node, {
          position: "relative",
          flex: "0 0 auto",
          height: "100%",
          "max-height": "100%",
          "min-height": "0",
          margin: "0",
          left: "auto",
          right: "auto",
          top: "auto",
          bottom: "auto",
          "max-width": `min(100%, calc(100vw - ${r}))`,
          "box-sizing": "border-box",
        });
      }
    });
  }

  document.querySelectorAll("[data-vaul-drawer-wrapper], [vaul-drawer-wrapper]").forEach((node) => {
    if (!(node instanceof HTMLElement) || isMainaChrome(node)) return;
    patchMainaLayerStyles(node, {
      position: "fixed",
      top: "0",
      bottom: "0",
      left: "0",
      right: r,
      width: "auto",
    });
  });

  document.querySelectorAll(
    '[data-vaul-drawer], [data-radix-sheet-content], [data-slot="sheet-content"]',
  ).forEach((node) => {
    if (!(node instanceof HTMLElement) || isMainaChrome(node)) return;
    patchMainaLayerStyles(node, {
      left: "0",
      right: r,
      width: "auto",
      "max-width": "none",
      "box-sizing": "border-box",
    });
  });

  document.querySelectorAll('[role="dialog"], [role="alertdialog"]').forEach((node) => {
    if (!(node instanceof HTMLElement) || isMainaChrome(node)) return;
    if (node.classList.contains("ReactModal__Content")) return;
    if (route === "path") {
      // Radix/shadcn Apply modal: do not set left:0/right:r — that overrides left:50% centering.
      patchPathJobViewportCenteredDialog(node, r);
      return;
    }
    if (route === "other") {
      patchMainaLayerStyles(node, {
        right: r,
        "max-width": `calc(100vw - ${r} - 1.5rem)`,
        "box-sizing": "border-box",
      });
      return;
    }
    patchMainaLayerStyles(node, {
      left: "0",
      right: r,
      width: "auto",
      "max-width": "none",
      "box-sizing": "border-box",
    });
  });
}

let mainaLayerSyncRaf = 0;
function scheduleMainaLayerSync(getReservedPx: () => number, panelOpen: boolean): void {
  if (mainaLayerSyncRaf) cancelAnimationFrame(mainaLayerSyncRaf);
  mainaLayerSyncRaf = requestAnimationFrame(() => {
    mainaLayerSyncRaf = 0;
    const px = panelOpen ? getReservedPx() : 0;
    syncMainaPageLayers(px);
  });
}

function installMainaLayerDomWatch(getReservedPx: () => number, getPanelOpen: () => boolean): void {
  let debounceTimer = 0;
  const runNow = () => scheduleMainaLayerSync(getReservedPx, getPanelOpen());
  const runDebounced = () => {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = 0;
      if (!getPanelOpen()) return;
      scheduleMainaLayerSync(getReservedPx, true);
    }, 48);
  };

  const obs = new MutationObserver((records) => {
    const open = getPanelOpen();
    const hasChildList = records.some((r) => r.type === "childList");
    if (!open) {
      if (hasChildList) scheduleMainaLayerSync(getReservedPx, false);
      return;
    }
    if (hasChildList) {
      runNow();
      return;
    }
    runDebounced();
  });

  const start = () =>
    obs.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["style", "class"],
    });
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}

if (!document.documentElement.hasAttribute(INIT_ATTR)) {
  document.documentElement.setAttribute(INIT_ATTR, "1");

  let panelOpen = false;
  let reactRoot: Root | null = null;

  function queueLayerSync() {
    scheduleMainaLayerSync(effectiveSidebarReservedPx, panelOpen);
  }

  installWellfoundJobsRouteSync(queueLayerSync);
  installMainaLayerDomWatch(effectiveSidebarReservedPx, () => panelOpen);

  const sidebarHost = document.createElement("div");
  sidebarHost.id = SIDEBAR_HOST_ID;
  Object.assign(sidebarHost.style, {
    position: "fixed",
    top: "0",
    right: "0",
    height: "100%",
    width: SIDEBAR_WIDTH,
    zIndex: "2147483646",
    transform: "translateX(100%)",
    transition: "transform 0.28s cubic-bezier(0.4, 0, 0.2, 1)",
    pointerEvents: "none",
    boxSizing: "border-box",
  } as CSSStyleDeclaration);

  const sidebarInner = document.createElement("div");
  sidebarInner.style.cssText =
    "height:100%;pointer-events:auto;background:#ffffff;border-left:1px solid #e4e4e7;";
  sidebarHost.appendChild(sidebarInner);

  const shadow = sidebarInner.attachShadow({ mode: "open" });
  const styleEl = document.createElement("style");
  styleEl.textContent = adaptPanelCssForShadow(panelCssRaw);
  shadow.appendChild(styleEl);
  const reactMount = document.createElement("div");
  reactMount.style.cssText = "height:100%;display:block;";
  shadow.appendChild(reactMount);

  const fabHost = document.createElement("div");
  fabHost.id = FAB_HOST_ID;
  Object.assign(fabHost.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    zIndex: "2147483647",
    transition: `right ${LAYOUT_TRANSITION}`,
  } as CSSStyleDeclaration);

  function mountPanel() {
    if (reactRoot) return;
    reactRoot = createRoot(reactMount);
    reactRoot.render(
      <MainaChatPanel
        embedded
        onRequestClose={() => setPanelOpen(false)}
      />,
    );
  }

  function syncPageInset() {
    const html = document.documentElement;
    html.style.transitionProperty = "padding-right";
    html.style.transitionDuration = "0.28s";
    html.style.transitionTimingFunction = "cubic-bezier(0.4, 0, 0.2, 1)";

    if (panelOpen) {
      const px = effectiveSidebarReservedPx();
      if (px > 0) {
        html.setAttribute("data-maina-sidebar-open", "");
        html.style.setProperty("--maina-reserved", `${px}px`);
        html.style.paddingRight = `${px}px`;
      } else {
        html.removeAttribute("data-maina-sidebar-open");
        html.style.removeProperty("--maina-reserved");
        html.style.paddingRight = "";
      }
    } else {
      html.removeAttribute("data-maina-sidebar-open");
      html.style.removeProperty("--maina-reserved");
      html.style.paddingRight = "";
    }
    queueLayerSync();
  }

  function updateFabPosition() {
    const reserve = panelOpen ? effectiveSidebarReservedPx() : 0;
    fabHost.style.transition = `right ${LAYOUT_TRANSITION}`;
    if (reserve > 0) {
      fabHost.style.right = `${reserve + 16}px`;
    } else if (panelOpen) {
      fabHost.style.right = "16px";
    } else {
      fabHost.style.right = "20px";
    }
  }

  function setPanelOpen(open: boolean) {
    panelOpen = open;
    sidebarHost.style.transform = open ? "translateX(0)" : "translateX(100%)";
    syncPageInset();
    fabHost.style.visibility = open ? "hidden" : "visible";
    fabHost.style.pointerEvents = open ? "none" : "auto";
    if (!open) {
      updateFabPosition();
    }
    renderFab();
    if (open) mountPanel();
    void chrome.storage.local.set({ [STORAGE_INJECTED_SIDEBAR_OPEN]: open });
  }

  function togglePanel() {
    setPanelOpen(!panelOpen);
  }

  const fabShadow = fabHost.attachShadow({ mode: "open" });
  const fabStyle = document.createElement("style");
  fabStyle.textContent = `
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
  fabShadow.appendChild(fabStyle);

  const wrap = document.createElement("div");
  wrap.className = "maina-wrap";
  const button = document.createElement("button");
  button.type = "button";
  const badge = document.createElement("span");
  badge.className = "maina-badge";

  let isJobPage = isWellfoundJobPage();

  function renderFab() {
    if (panelOpen) {
      button.className = "maina-fab maina-fab--close";
      button.textContent = "Close";
      button.ariaLabel = "Close Maina panel";
      button.title = "Close Maina (Alt+Shift+M)";
    } else {
      button.className = "maina-fab maina-fab--open";
      button.textContent = "M";
      button.ariaLabel = "Open Maina panel";
      button.title = "Open Maina (Alt+Shift+M)";
    }
    badge.className = `maina-badge ${isJobPage ? "maina-badge--detected" : "maina-badge--none"}`;
  }

  button.addEventListener("click", togglePanel);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === MSG.TOGGLE_INJECTED_SIDEBAR) {
      togglePanel();
      return;
    }

    if (message?.type === MSG.GET_JOB_DATA) {
      isJobPage = isWellfoundJobPage();
      renderFab();
      const data = extractJobData();
      sendResponse({ type: MSG.JOB_DATA_RESULT, data });
      return;
    }

    if (message?.type === MSG.EXTRACT_APPLY_FIELDS) {
      void extractApplyFormFields().then((result) => {
        sendResponse(result);
      });
      return true;
    }

    if (message?.type === MSG.FILL_APPLY_FIELDS) {
      const answers = Array.isArray(message.answers) ? message.answers : [];
      sendResponse(fillApplyFormFields(answers));
      return;
    }
  });

  renderFab();
  wrap.appendChild(button);
  wrap.appendChild(badge);
  fabShadow.appendChild(wrap);
  document.documentElement.appendChild(sidebarHost);
  document.documentElement.appendChild(fabHost);

  chrome.storage.local.get({ [STORAGE_INJECTED_SIDEBAR_OPEN]: false }, (stored) => {
    if (stored[STORAGE_INJECTED_SIDEBAR_OPEN]) setPanelOpen(true);
  });

  window.addEventListener(
    "resize",
    () => {
      if (!panelOpen) return;
      syncPageInset();
      updateFabPosition();
    },
    { passive: true },
  );
}
