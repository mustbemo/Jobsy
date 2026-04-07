/**
 * MV3: `chrome.runtime.sendMessage` without a callback returns a Promise that rejects
 * after an extension reload ("Extension context invalidated"). Use try/catch.
 */
export async function sendRuntimeMessage<T = unknown>(message: object): Promise<T | undefined> {
  try {
    return (await chrome.runtime.sendMessage(message)) as T | undefined;
  } catch {
    return undefined;
  }
}
