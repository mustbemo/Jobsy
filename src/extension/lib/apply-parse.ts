/** Parses model output into index-aligned answers for apply form fields. */
export function parseApplyAnswersJson(
  raw: string,
): { i: number; a: string }[] | null {
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();

  const start = s.indexOf("[");
  const end = s.lastIndexOf("]");
  if (start === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(s.slice(start, end + 1)) as unknown;
    if (!Array.isArray(parsed)) return null;

    const out: { i: number; a: string }[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") return null;
      const rec = item as Record<string, unknown>;
      if (typeof rec.i !== "number" || typeof rec.a !== "string") return null;
      out.push({ i: rec.i, a: rec.a });
    }
    return out;
  } catch {
    return null;
  }
}
