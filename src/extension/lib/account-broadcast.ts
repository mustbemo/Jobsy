import { MSG } from "./messages";

export function broadcastAccountUpdated(): void {
  try {
    chrome.runtime.sendMessage({ type: MSG.BROADCAST_ACCOUNT_UPDATED }, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    /* ignore */
  }
}
