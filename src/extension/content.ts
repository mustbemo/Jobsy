const WIDGET_ID = "hello-widget-root";
const TOGGLE_SIDE_PANEL_MESSAGE = "TOGGLE_SIDE_PANEL";
const GET_SIDE_PANEL_STATE_MESSAGE = "GET_SIDE_PANEL_STATE";
const CLICK_LEARN_MORE_MESSAGE = "CLICK_LEARN_MORE";
const SIDE_PANEL_STATE_UPDATED = "SIDE_PANEL_STATE_UPDATED";
const HOTKEY_DESCRIPTION =
  navigator.platform.toLowerCase().includes("mac")
    ? "Option+Shift+H"
    : "Alt+Shift+H";

type SidePanelResponse = {
  action?: "closed" | "opened";
  ok?: boolean;
};

type SidePanelStateResponse = {
  ok?: boolean;
  open?: boolean;
};

type LearnMoreClickResponse = {
  href?: string;
  message: string;
  ok: boolean;
};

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
  button.className =
    "tw-flex tw-h-14 tw-items-center tw-justify-center tw-rounded-full tw-shadow-lg tw-transition hover:tw-scale-105 focus:tw-outline-none focus:tw-ring-2";
  button.style.border = "none";
  button.style.cursor = "pointer";
  button.style.height = "56px";
  button.style.lineHeight = "1";
  button.style.borderRadius = "9999px";
  button.style.boxShadow = "0 12px 24px rgba(0, 0, 0, 0.25)";

  let panelOpen = false;

  const renderButton = () => {
    if (panelOpen) {
      button.textContent = "Close";
      button.ariaLabel = "Close side panel";
      button.title = `Close side panel (${HOTKEY_DESCRIPTION})`;
      button.style.width = "80px";
      button.style.background = "#ef4444";
      button.style.color = "#ffffff";
      button.style.fontSize = "14px";
      button.style.fontWeight = "700";
      return;
    }

    button.textContent = "😊";
    button.ariaLabel = "Open side panel";
    button.title = `Open side panel (${HOTKEY_DESCRIPTION} toggles side panel)`;
    button.style.width = "56px";
    button.style.background = "#facc15";
    button.style.color = "#111827";
    button.style.fontSize = "28px";
    button.style.fontWeight = "600";
  };

  const setPanelOpenState = (isOpen: boolean) => {
    panelOpen = isOpen;
    renderButton();
  };

  const getPayload = () => ({
    host: window.location.host,
    title: document.title,
    url: window.location.href,
  });

  const clickLearnMoreLink = (): LearnMoreClickResponse => {
    const allLinks = Array.from(
      document.querySelectorAll<HTMLAnchorElement>("a[href]"),
    );

    const linkByText = allLinks.find(
      (link) => link.textContent?.trim().toLowerCase() === "learn more",
    );
    const linkByHref = allLinks.find((link) =>
      link.href.includes("iana.org/domains/example"),
    );
    const targetLink = linkByText ?? linkByHref;

    if (!targetLink) {
      return {
        message: "Learn more link was not found on this page.",
        ok: false,
      };
    }

    targetLink.click();
    return {
      href: targetLink.href,
      message: "Clicked Learn more link.",
      ok: true,
    };
  };

  const toggleSidePanel = () => {
    void chrome.runtime
      .sendMessage({
        payload: getPayload(),
        type: TOGGLE_SIDE_PANEL_MESSAGE,
      })
      .then((response?: SidePanelResponse) => {
        if (response?.ok === false) {
          console.error(
            "Hello Widget: side panel toggle request was rejected by background worker",
          );
          return;
        }

        if (response?.action === "opened") {
          setPanelOpenState(true);
        } else if (response?.action === "closed") {
          setPanelOpenState(false);
        }
      })
      .catch((error: unknown) => {
        console.error("Hello Widget: failed to toggle side panel", error);
      });
  };

  const syncInitialPanelState = () => {
    void chrome.runtime
      .sendMessage({
        type: GET_SIDE_PANEL_STATE_MESSAGE,
      })
      .then((response?: SidePanelStateResponse) => {
        if (response?.ok && typeof response.open === "boolean") {
          setPanelOpenState(response.open);
        }
      })
      .catch((error: unknown) => {
        console.error("Hello Widget: failed to sync side panel state", error);
      });
  };

  button.addEventListener("click", () => {
    toggleSidePanel();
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
    toggleSidePanel();
  });

  chrome.runtime.onMessage.addListener(
    (
      message: { open?: unknown; type?: string },
      _sender,
      sendResponse: (response: LearnMoreClickResponse) => void,
    ) => {
      if (message?.type === SIDE_PANEL_STATE_UPDATED) {
        if (typeof message.open === "boolean") {
          setPanelOpenState(message.open);
        }
        return;
      }

      if (message?.type === CLICK_LEARN_MORE_MESSAGE) {
        sendResponse(clickLearnMoreLink());
      }
    },
  );

  renderButton();
  container.appendChild(button);
  shadowRoot.appendChild(container);
  document.documentElement.appendChild(host);

  syncInitialPanelState();
}
