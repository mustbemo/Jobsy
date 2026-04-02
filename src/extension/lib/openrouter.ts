import type { OpenRouterError, StreamChunk } from "./types";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "anthropic/claude-sonnet-4";
const MAX_RETRIES = 2;
const RETRY_BASE_MS = 1000;

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

function classifyError(status: number, body: string): OpenRouterError {
  if (status === 401 || status === 403)
    return {
      kind: "auth",
      message: "Invalid API key. Check your OpenRouter key in settings.",
      retryable: false,
    };

  if (status === 429)
    return {
      kind: "rate-limit",
      message: "Rate limited. Retrying shortly...",
      retryable: true,
    };

  if (status >= 500)
    return {
      kind: "model",
      message: `Model error (${status}): ${body.slice(0, 200)}`,
      retryable: true,
    };

  return {
    kind: "unknown",
    message: `Request failed (${status}): ${body.slice(0, 200)}`,
    retryable: false,
  };
}

export async function* streamChat(
  apiKey: string,
  messages: ChatMessage[],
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
          "X-Title": "Maina",
        },
        body: JSON.stringify({
          model: MODEL,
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
      lastError = classifyError(response.status, body);
      if (!lastError.retryable) throw lastError;
      continue;
    }

    const reader = response.body?.getReader();
    if (!reader) throw { kind: "unknown", message: "No response body", retryable: false } satisfies OpenRouterError;

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          yield { content: "", done: true };
          return;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;

          const data = trimmed.slice(6);
          if (data === "[DONE]") {
            yield { content: "", done: true };
            return;
          }

          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content;
            if (typeof content === "string" && content.length > 0) {
              yield { content, done: false };
            }
          } catch {
            // skip malformed chunks
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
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
      "X-Title": "Maina",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "user", content: "Say ok" }],
      max_tokens: 5,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw classifyError(response.status, body);
  }

  return true;
}
