import type { OpenRouterError, StreamChunk } from "./types";
import {
  OPENROUTER_MODEL,
  OPENROUTER_URL,
  classifyOpenRouterError,
  iterateOpenRouterSse,
  type OpenRouterChatMessage,
} from "./openrouter-sse";

const MAX_RETRIES = 2;
const RETRY_BASE_MS = 1000;

export type { OpenRouterChatMessage };

export async function* streamChat(
  apiKey: string,
  messages: OpenRouterChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<StreamChunk> {
  let lastError: OpenRouterError | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (signal?.aborted) return;

    if (attempt > 0 && lastError?.retryable) {
      const delay = RETRY_BASE_MS * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, delay));
    }

    let response: Response;
    try {
      response = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "chrome-extension://maina",
          "X-Title": "Jobsy",
        },
        body: JSON.stringify({
          model: OPENROUTER_MODEL,
          messages,
          stream: true,
          max_tokens: 2048,
        }),
        signal,
      });
    } catch (err) {
      if (signal?.aborted) return;
      lastError = {
        kind: "network",
        message: `Network error: ${err instanceof Error ? err.message : "connection failed"}`,
        retryable: attempt < MAX_RETRIES,
      };
      continue;
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      lastError = classifyOpenRouterError(response.status, body);
      if (!lastError.retryable) throw lastError;
      continue;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw { kind: "unknown", message: "No response body", retryable: false } satisfies OpenRouterError;
    }

    yield* iterateOpenRouterSse(reader, signal);
    return;
  }

  if (lastError) throw lastError;
}

export async function testConnection(apiKey: string): Promise<boolean> {
  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "chrome-extension://maina",
      "X-Title": "Jobsy",
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: [{ role: "user", content: "Say ok" }],
      max_tokens: 5,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw classifyOpenRouterError(response.status, body);
  }

  return true;
}
