const CONTEXT_KEY = "helloWidgetCurrentSite";
const CLICK_LEARN_MORE_MESSAGE = "CLICK_LEARN_MORE";
const SIDE_PANEL_CONTEXT_UPDATED = "SIDE_PANEL_CONTEXT_UPDATED";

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

const actionStatusElement = document.getElementById("action-status");
const clickLearnMoreButton = document.getElementById("click-learn-more");
const siteHostElement = document.getElementById("site-host");
const siteUrlElement = document.getElementById("site-url");

const setActionStatus = (
  message: string,
  kind: "error" | "idle" | "success" = "idle",
) => {
  if (!(actionStatusElement instanceof HTMLElement)) {
    return;
  }

  actionStatusElement.textContent = message;
  actionStatusElement.className = "action-status";
  if (kind !== "idle") {
    actionStatusElement.classList.add(kind);
  }
};

const renderContext = (context?: SidePanelContext) => {
  if (!(siteHostElement instanceof HTMLElement)) {
    return;
  }
  if (!(siteUrlElement instanceof HTMLElement)) {
    return;
  }

  if (!context) {
    siteHostElement.textContent = "No site selected yet";
    siteUrlElement.textContent = "Click the smiley widget on a website.";
    return;
  }

  siteHostElement.textContent = context.title || context.host || "Unknown site";
  siteUrlElement.textContent = context.url || "Unknown URL";
};

const loadInitialContext = async () => {
  const result = (await chrome.storage.session.get(
    CONTEXT_KEY,
  )) as Record<string, SidePanelContext | undefined>;
  renderContext(result[CONTEXT_KEY]);
};

const clickLearnMore = () => {
  if (!(clickLearnMoreButton instanceof HTMLButtonElement)) {
    return;
  }

  clickLearnMoreButton.disabled = true;
  setActionStatus("Trying to click Learn more...");

  void chrome.runtime
    .sendMessage({
      type: CLICK_LEARN_MORE_MESSAGE,
    })
    .then((response?: LearnMoreClickResponse) => {
      if (!response) {
        setActionStatus("No response from extension.", "error");
        return;
      }

      if (response.ok) {
        setActionStatus(response.message, "success");
        return;
      }

      setActionStatus(response.message, "error");
    })
    .catch((error: unknown) => {
      console.error("Hello Widget: click Learn more failed", error);
      setActionStatus("Failed to click Learn more.", "error");
    })
    .finally(() => {
      clickLearnMoreButton.disabled = false;
    });
};

if (clickLearnMoreButton instanceof HTMLButtonElement) {
  clickLearnMoreButton.addEventListener("click", clickLearnMore);
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== SIDE_PANEL_CONTEXT_UPDATED) {
    return;
  }

  if (
    !message.payload ||
    typeof message.payload !== "object" ||
    Array.isArray(message.payload)
  ) {
    return;
  }

  renderContext(message.payload as SidePanelContext);
});

void loadInitialContext();
