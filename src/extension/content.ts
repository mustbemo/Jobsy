const WIDGET_ID = "hello-widget-root";
const HOTKEY_DESCRIPTION =
  navigator.platform.toLowerCase().includes("mac")
    ? "Option+Shift+H"
    : "Alt+Shift+H";

if (!document.getElementById(WIDGET_ID)) {
  const host = document.createElement("div");
  host.id = WIDGET_ID;
  host.style.position = "fixed";
  host.style.bottom = "20px";
  host.style.right = "20px";
  host.style.zIndex = "2147483647";

  const shadowRoot = host.attachShadow({ mode: "open" });
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = chrome.runtime.getURL("content.css");
  shadowRoot.appendChild(stylesheet);

  const container = document.createElement("div");
  container.className = "tw-flex tw-flex-col tw-items-end";
  container.style.display = "flex";
  container.style.flexDirection = "column";
  container.style.alignItems = "flex-end";

  const button = document.createElement("button");
  button.type = "button";
  button.ariaLabel = "Say hello";
  button.title = `Show hello popup (${HOTKEY_DESCRIPTION})`;
  button.className =
    "tw-flex tw-h-14 tw-w-14 tw-items-center tw-justify-center tw-rounded-full tw-bg-amber-400 tw-text-2xl tw-shadow-lg tw-transition hover:tw-scale-105 hover:tw-bg-amber-300 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-amber-300";
  button.style.border = "none";
  button.style.cursor = "pointer";
  button.style.fontSize = "28px";
  button.style.lineHeight = "1";
  button.style.width = "56px";
  button.style.height = "56px";
  button.style.borderRadius = "9999px";
  button.style.background = "#facc15";
  button.style.boxShadow = "0 12px 24px rgba(0, 0, 0, 0.25)";
  button.textContent = "😊";

  const popup = document.createElement("div");
  popup.className =
    "tw-mb-3 tw-rounded-lg tw-bg-slate-900 tw-px-3 tw-py-2 tw-text-sm tw-font-medium tw-text-white tw-shadow-lg tw-transition";
  popup.textContent = "Hello";
  popup.style.marginBottom = "10px";
  popup.style.padding = "8px 12px";
  popup.style.borderRadius = "10px";
  popup.style.background = "#0f172a";
  popup.style.color = "#ffffff";
  popup.style.fontSize = "14px";
  popup.style.fontWeight = "600";
  popup.style.boxShadow = "0 10px 24px rgba(15, 23, 42, 0.35)";
  popup.style.opacity = "0";
  popup.style.transform = "translateY(4px)";
  popup.style.transition = "opacity 160ms ease, transform 160ms ease";
  popup.style.pointerEvents = "none";
  popup.style.display = "none";

  let popupVisible = false;
  let hideTimer: number | undefined;

  const hidePopup = () => {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }
    popupVisible = false;
    popup.style.opacity = "0";
    popup.style.transform = "translateY(4px)";
    window.setTimeout(() => {
      if (!popupVisible) {
        popup.style.display = "none";
      }
    }, 170);
  };

  const showPopup = (autoHideMs?: number) => {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }

    popupVisible = true;
    popup.style.display = "block";
    popup.style.opacity = "1";
    popup.style.transform = "translateY(0)";

    if (autoHideMs) {
      hideTimer = window.setTimeout(() => {
        hidePopup();
      }, autoHideMs);
    }
  };

  const togglePopup = () => {
    if (popupVisible) {
      hidePopup();
      return;
    }
    showPopup();
  };

  button.addEventListener("click", () => {
    showPopup(1600);
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT")
    ) {
      return;
    }

    const hotkeyPressed =
      event.altKey &&
      event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.repeat &&
      event.code === "KeyH";

    if (!hotkeyPressed) {
      return;
    }

    event.preventDefault();
    togglePopup();
  });

  container.appendChild(popup);
  container.appendChild(button);
  shadowRoot.appendChild(container);
  document.documentElement.appendChild(host);
}
