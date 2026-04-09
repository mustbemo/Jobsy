import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";

const MAX_CHARS = 28_000;

function truncate(text: string) {
  const t = text.trim();
  if (t.length <= MAX_CHARS) return t;
  return `${t.slice(0, MAX_CHARS)}\n\n[…truncated for processing]`;
}

export async function extractPlainTextFromResume(
  buffer: Buffer,
  fileName: string,
): Promise<{ text: string; error?: string }> {
  const lower = fileName.toLowerCase();

  try {
    if (lower.endsWith(".pdf")) {
      const parser = new PDFParse({ data: buffer });
      try {
        const result = await parser.getText();
        const text = result.text?.trim() ?? "";
        if (!text) return { text: "", error: "No text could be read from this PDF (it may be image-only)." };
        return { text: truncate(text) };
      } finally {
        await parser.destroy();
      }
    }

    if (lower.endsWith(".docx")) {
      const result = await mammoth.extractRawText({ buffer });
      const text = result.value?.trim() ?? "";
      if (!text) return { text: "", error: "No text could be read from this Word document." };
      return { text: truncate(text) };
    }

    if (lower.endsWith(".txt") || lower.endsWith(".md")) {
      const text = buffer.toString("utf8").trim();
      if (!text) return { text: "", error: "This text file appears empty." };
      return { text: truncate(text) };
    }

    return {
      text: "",
      error: "Unsupported format. Please upload a PDF, DOCX, or TXT file.",
    };
  } catch {
    return {
      text: "",
      error: "We could not parse this file. Try a different export or PDF.",
    };
  }
}
