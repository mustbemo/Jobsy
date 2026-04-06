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
  /** Matches apply field index from extraction / model JSON `i`. */
  index: number;
  label: string;
  answer: string;
};

export type MatchBullet = {
  summary: string;
  detail: string;
};

export type MatchSection = {
  title: string;
  items: MatchBullet[];
};

export type MatchAnalysis = {
  score: number;
  sections: MatchSection[];
  verdict: string;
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
