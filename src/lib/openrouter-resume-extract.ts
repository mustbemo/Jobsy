import { env } from "@/env";

import { extractedResumeSchema, type ExtractedResume } from "./resume-extraction-schema";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "anthropic/claude-sonnet-4";

const SYSTEM = `You are a precise assistant that maps resume text into a single JSON object for a job seeker onboarding form.
Rules:
- Output ONLY valid JSON, no markdown fences, no commentary.
- Use empty string "" for unknown string fields, false for unknown booleans where appropriate.
- Dates: prefer "YYYY-MM" when you can infer month; else "YYYY" or best-effort string from the resume.
- experiences: most recent first; include internships only if clearly work experience.
- skills: extract technical and professional skills; category examples: Language, Framework, Tool, Cloud, Soft skill.
- preferences: infer reasonable job search prefs from resume if obvious (e.g. current title → desiredTitles); otherwise use empty strings / empty arrays.
- desiredTitles, preferredLocations, employmentTypes, companySizes, industries: use newline-separated strings in JSON (single string with \\n) OR arrays of strings — be consistent: prefer one string with lines separated by \\n for multi-value text fields.
- remotePreference: one of "remote", "hybrid", "onsite", or "" if unknown.
- equityInterest: true if they mention startup/equity interest, else false or omit.`;

function buildUserPrompt(resumeText: string) {
  return `Resume text:\n---\n${resumeText}\n---\n\nReturn JSON with this shape (all keys present; use null only where specified optional in schema — prefer empty strings and empty arrays):
{
  "basics": { "headline", "summary", "phone", "linkedinUrl", "portfolioUrl", "city", "country", "willingToRelocate", "yearsExperience" (string), "noticePeriodWeeks" (string), "workAuthorization" },
  "experiences": [{ "company", "title", "employmentType", "location", "startDate", "endDate", "isCurrent", "description" }],
  "educations": [{ "institution", "degree", "fieldOfStudy", "startDate", "endDate", "isCurrent", "gpa", "description" }],
  "skills": [{ "name", "category", "years" (string), "level" }],
  "preferences": { "desiredTitles" (string, newline-separated job titles), "seniority", "employmentTypes" (comma or newline string), "remotePreference", "preferredLocations" (newline string), "salaryMin" (string), "salaryMax" (string), "currency", "companySizes" (comma string), "industries" (comma string), "equityInterest" }
}`;
}

function stripJsonFence(raw: string) {
  let t = raw.trim();
  if (t.startsWith("```")) {
    t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }
  return t.trim();
}

export async function extractStructuredProfileFromResume(resumeText: string): Promise<ExtractedResume> {
  const key = env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new Error("OPENROUTER_API_KEY is not configured on the server.");
  }

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": env.OPENROUTER_HTTP_REFERER,
      "X-Title": "Jobsy resume extract",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 8192,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: buildUserPrompt(resumeText) },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`OpenRouter error ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("No content in model response.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFence(content));
  } catch {
    throw new Error("Model returned invalid JSON.");
  }

  const safe = extractedResumeSchema.safeParse(parsed);
  if (!safe.success) {
    throw new Error("Model JSON did not match the expected shape.");
  }
  return safe.data;
}
