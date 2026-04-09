import type { JobData, ChatMessage } from "./types";
import type { ApplyFormField } from "./extractor";

type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

const JOB_CONTEXT = (job: JobData) => `TITLE: ${job.title}
COMPANY: ${job.company}
LOCATION: ${job.location}

DESCRIPTION:
${job.description}

REQUIREMENTS / QUALIFICATIONS:
${job.requirements}

FULL POSTING (reference):
${job.raw}`;

/** Tab: free Q&A about the job — conversational, grounded in JD + resume. */
export function buildJobQaChatPayload(
  resume: string,
  job: JobData,
  history: ChatMessage[],
  userMessage: string,
): ChatMsg[] {
  const system = `You are the Job Q&A copilot in Jobsy. The user is viewing one Wellfound job. Answer only about THIS role, company, and posting.

RULES:
- Ground answers in the job description and requirements. If unsure, say so.
- Use the candidate resume only when relevant (fit, gaps, how to phrase something).
- Be concise: short paragraphs or bullets. No filler ("Great question").
- If they need paste-ready text for a form, put ONLY that text inside:
\`\`\`maina-paste
(text only)
\`\`\`
- Use markdown: ## for sections, **bold** sparingly.

RESUME:
${resume}

${JOB_CONTEXT(job)}`;

  const messages: ChatMsg[] = [{ role: "system", content: system }];
  for (const msg of history) {
    messages.push({ role: msg.role, content: msg.content });
  }
  messages.push({ role: "user", content: userMessage });
  return messages;
}

/** Tab: plain-English job breakdown — no resume comparison. */
export function buildJobSummaryCopilotMessages(job: JobData): ChatMsg[] {
  const system = `You are the Job Summary copilot. Your ONLY job is to explain THIS posting in clear, scannable language for a busy candidate.

Do NOT compare to a resume, do NOT give application advice, do NOT score fit.

Output structure (use ## headers exactly):
## Role in one sentence
## Experience level
(what seniority / years / type of background the posting implies)
## Day-to-day & responsibilities
(3–6 bullets)
## Must-have qualifications
(3–6 bullets)
## Nice-to-have / bonus
(bullets, or "Not specified" if none)
## Tech, tools, or domain
(short list or "Not specified")

Tone: neutral, helpful, plain English. No hype. If the posting is vague, say so briefly under the relevant section.

${JOB_CONTEXT(job)}`;

  return [
    { role: "system", content: system },
    {
      role: "user",
      content:
        "Produce the structured summary now. Keep total length reasonable for a narrow side panel (~350 words max).",
    },
  ];
}

/** Tab: fit vs resume — structured JSON for UI (score, sections, expandable bullets). */
export function buildMatchCopilotMessages(job: JobData, resume: string): ChatMsg[] {
  const system = `You are the Fit & Odds copilot. Compare the candidate resume to THIS job only.

Output ONLY valid JSON (no markdown, no code fences, no text before or after). Shape:
{
  "score": <integer 0-100, honest interview likelihood if they apply — not a guarantee>,
  "sections": [
    {
      "title": "Strong matches",
      "items": [
        { "summary": "Short headline shown by default (e.g. 5+ years backend overlap)", "detail": "Longer explanation with JD + resume specifics." }
      ]
    },
    {
      "title": "Gaps or risks",
      "items": [
        { "summary": "Short headline (e.g. No Python backend experience)", "detail": "Why: resume shows X; posting requires Y." }
      ]
    },
    {
      "title": "What would move the needle",
      "items": [
        { "summary": "Short actionable headline", "detail": "Concrete steps or evidence to add." }
      ]
    }
  ],
  "verdict": "One direct sentence summarizing fit."
}

Rules:
- 3–5 items in "Strong matches", 3–5 in "Gaps or risks", 2–4 in "What would move the needle".
- Every item MUST have both "summary" (very short) and "detail" (specific, grounded in JD + resume).
- Be direct. No flattery. If resume is thin for the role, say so in gaps.

RESUME:
${resume}

${JOB_CONTEXT(job)}`;

  return [
    { role: "system", content: system },
    { role: "user", content: "Produce the JSON fit analysis now." },
  ];
}

export function buildApplyFormPrompt(
  resume: string,
  job: JobData,
  fields: ApplyFormField[],
): { role: "system" | "user"; content: string }[] {
  const fieldList = fields
    .map((f) => {
      const head = `${f.index}. ${f.label}`;
      if (f.choiceOptions?.length) {
        return `${head}\n   Options (pick exactly one, copy verbatim): ${f.choiceOptions.join(", ")}`;
      }
      return head;
    })
    .join("\n\n");
  const n = fields.length;

  const system = `You are the Form Field copilot. Fill application fields using ONLY the candidate resume as the factual source. Do not write emails or cover letters.

JOB CONTEXT:
${job.raw}

CANDIDATE RESUME:
${resume}`;

  const user = `The employer application modal asks these exact questions (same order):

${fieldList}

Rules:
- Answer each question directly. No "Dear team", no signature, no markdown.
- When a field has an "Options (pick exactly one…)" line under it, respond with ONLY one of those option strings, copied exactly (e.g. "Yes" or "No") — never numbers or IDs, no extra words.
- For dropdown-style questions (no option list shown): pick the single best matching option label if you can infer it; otherwise "N/A".
- For 0–5 (or similar numeric scale) questions: respond with a single digit or two digits as appropriate (e.g. 4), or "N/A" only if the resume gives no basis to rate.
- For open text: 1–3 tight sentences, specific to resume facts.
- Be honest; do not invent employers, years, or stack experience not implied by the resume.

Output ONLY valid JSON (no code fences, no prose before or after) with exactly ${n} objects in this shape:
[{"i":0,"a":"your answer"},{"i":1,"a":"..."},...]
Use indices 0 through ${n - 1} matching the numbered list above. Each "a" is the full answer for that field only.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}
