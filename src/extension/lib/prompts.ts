import type { JobData, ActionButtonConfig, ChatMessage } from "./types";

export const ACTION_BUTTONS: ActionButtonConfig[] = [
  {
    id: "match-score",
    label: "Match Score",
    icon: "🎯",
    prompt: "What's my match score for this job? Rate 0-100. Output the score prominently first, then give a concise bullet-point explanation covering key matching skills, alignment with requirements, and overall fit. No fluff.",
  },
  {
    id: "full-analysis",
    label: "Full Analysis",
    icon: "📊",
    prompt: "Give me a full analysis of my fit for this job. Include: match score (0-100), top strengths with specifics, gaps/risks with severity, application strategy, and a ready-to-use founder-friendly apply note (120-150 words). Be thorough but don't repeat yourself.",
  },
];

export function buildSystemPrompt(resume: string, job: JobData): string {
  return `You are Maina, an AI career advisor inside a Chrome extension. The user is looking at a job posting on Wellfound. You have their resume and the full job details. Be direct, specific, and reference actual details from both the resume and job. Keep responses concise and actionable. Use markdown formatting.

CANDIDATE RESUME:
${resume}

JOB POSTING:
Title: ${job.title}
Company: ${job.company}
Location: ${job.location}

${job.description}

REQUIREMENTS:
${job.requirements}`;
}

export function buildChatPayload(
  resume: string,
  job: JobData,
  history: ChatMessage[],
  userMessage: string,
): { role: "system" | "user" | "assistant"; content: string }[] {
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: buildSystemPrompt(resume, job) },
  ];

  for (const msg of history) {
    messages.push({ role: msg.role, content: msg.content });
  }

  messages.push({ role: "user", content: userMessage });

  return messages;
}
