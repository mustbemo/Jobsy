import type { OpenRouterError, StreamChunk } from "./types";

const FREE_MODELS = [
  "arcee-ai/trinity-large-preview:free",
  "stepfun/step-3.5-flash:free",
  "z-ai/glm-4.5-air:free",
  "nvidia/nemotron-3-nano-30b-a3b:free",
  "qwen/qwen3-vl-235b-a22b-thinking",
  "qwen/qwen3-vl-30b-a3b-thinking",
];

const CHEAP_FAST_MODELS = [
  "google/gemini-2.5-flash-lite",
  "openai/gpt-4o-mini",
  "deepseek/deepseek-v3.2",
  "xiaomi/mimo-v2-flash",
];

const EXPENSIVE_SMART_MODELS = [
  "anthropic/claude-sonnet-4",
  "anthropic/claude-3.5-sonnet",
  "google/gemini-2.5-flash-lite",
  "openai/gpt-4o-mini",
  "deepseek/deepseek-v3.2",
  "xiaomi/mimo-v2-flash",
];

/** Shared SSE parser for OpenRouter streaming responses (used in panel or service worker). */
export async function* iterateOpenRouterSse(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<StreamChunk> {
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) return;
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
          const parsed = JSON.parse(data) as {
            choices?: { delta?: { content?: string } }[];
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (typeof content === "string" && content.length > 0) {
            yield { content, done: false };
          }
        } catch {
          /* skip */
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export type OpenRouterChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const OPENROUTER_MODEL =
  FREE_MODELS[Math.floor(Math.random() * FREE_MODELS.length)];

export function classifyOpenRouterError(
  status: number,
  body: string,
): OpenRouterError {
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
