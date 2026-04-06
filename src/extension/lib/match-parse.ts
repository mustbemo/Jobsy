import type { MatchAnalysis, MatchBullet, MatchSection } from "./types";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asString(v: unknown): string | null {
  return typeof v === "string" ? v.trim() : null;
}

function normalizeBullet(raw: unknown): MatchBullet | null {
  if (!isRecord(raw)) return null;
  const summary = asString(raw.summary) ?? asString(raw.headline) ?? asString(raw.title);
  if (!summary) return null;
  const detail =
    asString(raw.detail) ?? asString(raw.body) ?? asString(raw.explanation) ?? "";
  return { summary, detail };
}

function normalizeSection(raw: unknown): MatchSection | null {
  if (!isRecord(raw)) return null;
  const title = asString(raw.title) ?? asString(raw.heading);
  if (!title) return null;
  const itemsRaw = raw.items;
  if (!Array.isArray(itemsRaw)) return null;
  const items: MatchBullet[] = [];
  for (const row of itemsRaw) {
    if (typeof row === "string") {
      const s = row.trim();
      if (s) items.push({ summary: s, detail: "" });
      continue;
    }
    const b = normalizeBullet(row);
    if (b) items.push(b);
  }
  if (items.length === 0) return null;
  return { title, items };
}

export function parseMatchAnalysis(raw: string): MatchAnalysis | null {
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first === -1 || last <= first) return null;
  s = s.slice(first, last + 1);

  let parsed: unknown;
  try {
    parsed = JSON.parse(s) as unknown;
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;

  const scoreRaw = parsed.score;
  const scoreNum =
    typeof scoreRaw === "number"
      ? scoreRaw
      : typeof scoreRaw === "string"
        ? parseInt(scoreRaw, 10)
        : NaN;
  if (Number.isNaN(scoreNum)) return null;
  const score = Math.min(100, Math.max(0, Math.round(scoreNum)));

  const sectionsRaw = parsed.sections;
  if (!Array.isArray(sectionsRaw)) return null;
  const sections: MatchSection[] = [];
  for (const row of sectionsRaw) {
    const sec = normalizeSection(row);
    if (sec) sections.push(sec);
  }
  if (sections.length === 0) return null;

  const verdict = asString(parsed.verdict) ?? "";

  return { score, sections, verdict };
}
