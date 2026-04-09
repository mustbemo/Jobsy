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

function findJsonObjectEnd(source: string, startIndex: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === "{") {
      depth += 1;
      continue;
    }

    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }

  return -1;
}

/** Best-effort parser for partial streaming JSON array output. */
export function parseApplyAnswersPartial(
  raw: string,
): { i: number; a: string }[] {
  const source = raw.trim();
  const arrayStart = source.indexOf("[");
  if (arrayStart === -1) return [];

  const rows: { i: number; a: string }[] = [];
  let cursor = arrayStart + 1;

  while (cursor < source.length) {
    while (cursor < source.length && /[\s,\n\r\t]/.test(source[cursor])) cursor += 1;
    if (cursor >= source.length || source[cursor] === "]") break;
    if (source[cursor] !== "{") {
      cursor += 1;
      continue;
    }

    const end = findJsonObjectEnd(source, cursor);
    if (end === -1) break;

    const candidate = source.slice(cursor, end + 1);
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === "object") {
        const rec = parsed as Record<string, unknown>;
        if (typeof rec.i === "number" && typeof rec.a === "string") {
          rows.push({ i: rec.i, a: rec.a });
        }
      }
    } catch {
      /* ignore incomplete or malformed object */
    }

    cursor = end + 1;
  }

  const byIndex = new Map<number, string>();
  for (const row of rows) byIndex.set(row.i, row.a);
  return [...byIndex.entries()].map(([i, a]) => ({ i, a }));
}
