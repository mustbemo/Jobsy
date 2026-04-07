export type AssistantSegment =
  | { type: "markdown"; text: string }
  | { type: "paste"; text: string };

export type ParsedAssistant = {
  score: number | null;
  segments: AssistantSegment[];
};

function stripIncompleteFence(raw: string): string {
  const lastTriple = raw.lastIndexOf("```");
  if (lastTriple === -1) return raw;
  const after = raw.slice(lastTriple);
  if ((after.match(/```/g) ?? []).length === 1) return raw.slice(0, lastTriple);
  return raw;
}

function parseScoreFromStart(text: string): { score: number | null; rest: string } {
  const lines = text.split("\n");
  let score: number | null = null;
  let startIdx = 0;

  const linePatterns = [
    /^\*{0,2}Score:?\s*(\d{1,3})\s*(?:\/\s*100)?\*{0,2}\s*$/i,
    /^SCORE:\s*(\d{1,3})\s*$/i,
    /^Match\s*score:?\s*(\d{1,3})\s*(?:\/\s*100)?\s*$/i,
  ];

  for (let i = 0; i < Math.min(4, lines.length); i++) {
    const line = lines[i].trim();
    for (const p of linePatterns) {
      const m = line.match(p);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n)) score = Math.min(100, Math.max(0, n));
        startIdx = i + 1;
        break;
      }
    }
    if (score !== null) break;
  }

  const rest = lines.slice(startIdx).join("\n").trim();
  return { score, rest: rest || text };
}

function splitPasteBlocks(raw: string): AssistantSegment[] {
  const pasteRe = /```(?:maina-paste|paste)\s*\n([\s\S]*?)```/gi;
  const segments: AssistantSegment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = pasteRe.exec(raw)) !== null) {
    if (m.index > last) {
      const md = raw.slice(last, m.index).trim();
      if (md) segments.push({ type: "markdown", text: md });
    }
    const body = m[1].trim();
    if (body) segments.push({ type: "paste", text: body });
    last = pasteRe.lastIndex;
  }
  const tail = raw.slice(last).trim();
  if (tail) segments.push({ type: "markdown", text: tail });
  if (segments.length === 0 && raw.trim()) segments.push({ type: "markdown", text: raw.trim() });
  return segments;
}

export function parseAssistantContent(raw: string, streamComplete: boolean): ParsedAssistant {
  const safe = streamComplete ? raw : stripIncompleteFence(raw);
  const { score, rest } = parseScoreFromStart(safe.trim());
  const segments = splitPasteBlocks(rest);

  if (score === null) {
    const fallback = safe.match(/\b(\d{1,3})\s*\/\s*100\b/);
    if (fallback) {
      const n = parseInt(fallback[1], 10);
      if (!Number.isNaN(n)) {
        return {
          score: Math.min(100, Math.max(0, n)),
          segments: segments.length ? segments : [{ type: "markdown", text: rest }],
        };
      }
    }
  }

  const filtered = segments.filter(
    (s) => s.type === "paste" || (s.type === "markdown" && s.text.trim().length > 0),
  );

  if (filtered.length === 0) {
    return { score, segments: [{ type: "markdown", text: rest || safe.trim() || "…" }] };
  }

  return { score, segments: filtered };
}
