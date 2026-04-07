import type { StreamChunk } from "./types";
import type { OpenRouterChatMessage } from "./openrouter-sse";

export const OPENROUTER_PORT_NAME = "maina-openrouter";

/**
 * Stream OpenRouter from the service worker (avoids page-origin CORS on Wellfound).
 */
export async function* streamChatViaBackground(
  apiKey: string,
  messages: OpenRouterChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<StreamChunk> {
  const port = chrome.runtime.connect({ name: OPENROUTER_PORT_NAME });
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

  port.postMessage({ type: "start", apiKey, messages });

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
