import { createRoot, type Root } from "react-dom/client";
import { JobsyChatPanel } from "./panel-ui";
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
/** FAB vertical position (px from viewport top), persisted so drag position survives reloads. */
const STORAGE_FAB_TOP_PX = "mainaFabTopPx";
const FAB_MARGIN = 8;
/** Fallback height for clamp before layout / max button size. */
const FAB_HOST_MIN_HEIGHT = 48;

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
  /** Distance from viewport top to the top edge of the FAB host (vertical drag only). */
  let fabTopPx = Math.max(
    FAB_MARGIN,
    window.innerHeight - FAB_MARGIN - FAB_HOST_MIN_HEIGHT - 20,
  );
  let fabDragging = false;

  Object.assign(fabHost.style, {
    position: "fixed",
    top: `${fabTopPx}px`,
    right: "0",
    bottom: "auto",
    left: "auto",
    zIndex: "2147483647",
    transition: `right ${LAYOUT_TRANSITION}`,
    touchAction: "manipulation",
  } as CSSStyleDeclaration);

  function clampFabTopPx(px: number): number {
    const h = Math.max(fabHost.getBoundingClientRect().height || FAB_HOST_MIN_HEIGHT, FAB_HOST_MIN_HEIGHT);
    const maxTop = window.innerHeight - h - FAB_MARGIN;
    return Math.min(Math.max(FAB_MARGIN, px), maxTop);
  }

  function applyFabVerticalPosition(): void {
    fabTopPx = clampFabTopPx(fabTopPx);
    fabHost.style.top = `${fabTopPx}px`;
  }

  function mountPanel() {
    if (reactRoot) return;
    reactRoot = createRoot(reactMount);
    reactRoot.render(
      <JobsyChatPanel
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
    if (!fabDragging) {
      fabHost.style.transition = `right ${LAYOUT_TRANSITION}`;
    }
    if (reserve > 0) {
      fabHost.style.right = `${reserve}px`;
    } else if (panelOpen) {
      fabHost.style.right = "0";
    } else {
      fabHost.style.right = "0";
    }
  }

  function applyFabGeometry() {
    applyFabVerticalPosition();
    updateFabPosition();
  }

  function setPanelOpen(open: boolean) {
    panelOpen = open;
    sidebarHost.style.transform = open ? "translateX(0)" : "translateX(100%)";
    syncPageInset();
    fabHost.style.visibility = open ? "hidden" : "visible";
    fabHost.style.pointerEvents = open ? "none" : "auto";
    if (!open) {
      applyFabGeometry();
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
    .maina-wrap {
      position: relative;
      display: inline-flex;
    }
    .maina-launcher-card {
      display: flex;
      flex-direction: row;
      align-items: stretch;
      background: #ffffff;
      border-radius: 11px;
      box-shadow: 0 2px 12px rgba(15, 23, 42, 0.1);
      overflow: visible;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .maina-launcher-main {
      position: relative;
      flex: 0 0 auto;
    }
    .maina-launcher-open {
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding: 8px 10px;
      border: none;
      background: #ffffff;
      cursor: pointer;
      border-radius: 11px;
      transition: background 0.15s ease;
    }
    .maina-launcher-open:hover {
      background: #ffffff;
    }
    .maina-launcher-open:active {
      background: #fafafa;
    }
    .maina-launcher-logo {
      width: 30px;
      height: 30px;
      object-fit: contain;
      display: block;
      pointer-events: none;
    }
    .maina-fab-drag {
      flex: 0 0 0;
      width: 0;
      min-width: 0;
      max-width: 0;
      opacity: 0;
      overflow: hidden;
      padding: 0;
      border: none;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: grab;
      touch-action: none;
      background: #ffffff;
      transition: flex 0.2s ease, opacity 0.15s ease, min-width 0.2s ease, width 0.2s ease;
    }
    .maina-launcher-card:hover .maina-fab-drag {
      flex: 0 0 18px;
      width: 18px;
      min-width: 18px;
      max-width: 18px;
      opacity: 1;
      border-left: 1px solid #e4e4e7;
    }
    .maina-fab-drag:active {
      cursor: grabbing;
    }
    .maina-fab-drag-grip {
      display: grid;
      grid-template-columns: 3px 3px;
      gap: 3px 4px;
      align-content: center;
      justify-items: center;
      padding: 4px 0;
    }
    .maina-fab-drag-grip span {
      width: 3px;
      height: 3px;
      border-radius: 50%;
      background: #64748b;
      opacity: 0;
      transition: opacity 0.15s ease;
    }
    .maina-launcher-card:hover .maina-fab-drag-grip span {
      opacity: 0.9;
    }
    .maina-badge {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      border: 1.5px solid #ffffff;
      pointer-events: none;
    }
    .maina-badge--detected { background: #22c55e; }
    .maina-badge--none { background: #94a3b8; }
  `;
  fabShadow.appendChild(fabStyle);

  const wrap = document.createElement("div");
  wrap.className = "maina-wrap";
  const launcherCard = document.createElement("div");
  launcherCard.className = "maina-launcher-card";

  const mainCol = document.createElement("div");
  mainCol.className = "maina-launcher-main";

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "maina-launcher-open";
  openBtn.ariaLabel = "Open Jobsy panel";
  openBtn.title = "Open Jobsy (Alt+Shift+M)";

  const logoImg = document.createElement("img");
  logoImg.className = "maina-launcher-logo";
  logoImg.alt = "";
  logoImg.src = chrome.runtime.getURL("logo.png");
  logoImg.loading = "lazy";
  logoImg.decoding = "async";
  openBtn.appendChild(logoImg);

  const dragHandle = document.createElement("div");
  dragHandle.className = "maina-fab-drag";
  dragHandle.setAttribute("aria-hidden", "true");
  dragHandle.title = "Drag up or down";
  const grip = document.createElement("div");
  grip.className = "maina-fab-drag-grip";
  for (let i = 0; i < 6; i += 1) {
    grip.appendChild(document.createElement("span"));
  }
  dragHandle.appendChild(grip);

  const badge = document.createElement("span");
  badge.className = "maina-badge";

  mainCol.appendChild(openBtn);
  mainCol.appendChild(badge);
  launcherCard.appendChild(mainCol);
  launcherCard.appendChild(dragHandle);
  wrap.appendChild(launcherCard);
  wrap.appendChild(badge);

  let isJobPage = isWellfoundJobPage();

  function renderFab() {
    badge.className = `maina-badge ${isJobPage ? "maina-badge--detected" : "maina-badge--none"}`;
  }

  openBtn.addEventListener("click", () => {
    togglePanel();
  });

  dragHandle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startClientY = e.clientY;
    const startTop = fabTopPx;
    fabDragging = true;
    dragHandle.style.cursor = "grabbing";
    fabHost.style.transition = "none";
    try {
      dragHandle.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    const onMove = (ev: PointerEvent) => {
      fabTopPx = clampFabTopPx(startTop + (ev.clientY - startClientY));
      fabHost.style.top = `${fabTopPx}px`;
    };

    const onUp = (ev: PointerEvent) => {
      dragHandle.removeEventListener("pointermove", onMove);
      dragHandle.removeEventListener("pointerup", onUp);
      dragHandle.removeEventListener("pointercancel", onUp);
      try {
        dragHandle.releasePointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      fabDragging = false;
      dragHandle.style.cursor = "grab";
      fabHost.style.transition = `right ${LAYOUT_TRANSITION}`;
      applyFabVerticalPosition();
      updateFabPosition();
      void chrome.storage.local.set({ [STORAGE_FAB_TOP_PX]: fabTopPx });
    };

    dragHandle.addEventListener("pointermove", onMove);
    dragHandle.addEventListener("pointerup", onUp);
    dragHandle.addEventListener("pointercancel", onUp);
  });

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
  fabShadow.appendChild(wrap);
  document.documentElement.appendChild(sidebarHost);
  document.documentElement.appendChild(fabHost);

  chrome.storage.local.get(
    { [STORAGE_INJECTED_SIDEBAR_OPEN]: false, [STORAGE_FAB_TOP_PX]: null as number | null },
    (stored) => {
      const raw = stored[STORAGE_FAB_TOP_PX];
      if (typeof raw === "number" && !Number.isNaN(raw)) {
        fabTopPx = raw;
      }
      applyFabGeometry();
      if (stored[STORAGE_INJECTED_SIDEBAR_OPEN]) setPanelOpen(true);
    },
  );

  window.addEventListener(
    "resize",
    () => {
      fabTopPx = clampFabTopPx(fabTopPx);
      applyFabGeometry();
      if (panelOpen) syncPageInset();
    },
    { passive: true },
  );
}
