import type { StreamChunk } from "./types";
import type { OpenRouterChatMessage } from "./openrouter-sse";
import { isExtensionContextValid, mapExtensionRuntimeUnknown } from "./extension-context";

export const OPENROUTER_PORT_NAME = "maina-openrouter";

/**
 * Stream OpenRouter from the service worker (avoids page-origin CORS on Wellfound).
 */
export async function* streamChatViaBackground(
  apiKey: string,
  messages: OpenRouterChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<StreamChunk> {
  if (!isExtensionContextValid()) {
    throw new Error(mapExtensionRuntimeUnknown(new Error("Extension context invalidated.")));
  }
  let port: chrome.runtime.Port;
  try {
    port = chrome.runtime.connect({ name: OPENROUTER_PORT_NAME });
  } catch (e: unknown) {
    throw new Error(mapExtensionRuntimeUnknown(e));
  }
  const queue: Array<{ content?: string; done?: boolean; error?: string }> = [];
  let notify: (() => void) | null = null;
  const waitNext = () =>
    new Promise<void>((r) => {
      notify = r;
    });

  const pump = () => {
    notify?.();
    notify = null;
  };

  const onAbort = () => port.disconnect();
  signal?.addEventListener("abort", onAbort);

  port.onMessage.addListener((msg: { content?: string; done?: boolean; error?: string }) => {
    queue.push(msg);
    pump();
  });

  try {
    port.postMessage({ type: "start", apiKey, messages });
  } catch (e: unknown) {
    signal?.removeEventListener("abort", onAbort);
    try {
      port.disconnect();
    } catch {
      /* ignore */
    }
    throw new Error(mapExtensionRuntimeUnknown(e));
  }

  try {
    while (true) {
      while (queue.length === 0) await waitNext();
      const msg = queue.shift()!;
      if (msg.error) throw new Error(msg.error);
      const chunk: StreamChunk = {
        content: msg.content ?? "",
        done: Boolean(msg.done),
      };
      yield chunk;
      if (chunk.done) return;
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    try {
      port.disconnect();
    } catch {
      /* ignore */
    }
  }
}
