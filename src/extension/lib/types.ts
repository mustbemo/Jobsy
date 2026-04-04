export type JobData = {
  title: string;
  company: string;
  location: string;
  description: string;
  requirements: string;
  url: string;
  raw: string;
};

export type ApplyDraftItem = {
  label: string;
  answer: string;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  applyDraft?: ApplyDraftItem[];
};

export type ActionButtonConfig = {
  id: string;
  label: string;
  icon: string;
  prompt: string;
};

export type OpenRouterError = {
  kind: "auth" | "rate-limit" | "network" | "model" | "unknown";
  message: string;
  retryable: boolean;
};

export type StreamChunk = {
  content: string;
  done: boolean;
};
