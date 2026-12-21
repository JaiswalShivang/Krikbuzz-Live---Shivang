const LEADING_OVER_PREFIX = /^\s*\d+\.\d+\s*[:\-–]\s*/;
const MARKDOWN_CHARS = /[*_#`]+/g;
const WRAPPING_QUOTES = /^["'“”‘’]+|["'“”‘’]+$/g;
const DANGLING_SEPARATORS = /[\s,\-–—:;|/]+$/;

export function sanitizeCommentary(text: string): string | null {
  let cleaned = text.trim().replace(/\s+/g, " ");
  cleaned = cleaned.replace(LEADING_OVER_PREFIX, "").trim();
  cleaned = cleaned.replace(WRAPPING_QUOTES, "").trim();
  cleaned = cleaned.replace(MARKDOWN_CHARS, "").trim();
  cleaned = cleaned.replace(WRAPPING_QUOTES, "").trim();
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return null;
  }

  const words = cleaned.split(" ").filter((word) => word.length > 0);
  if (words.length < 2) {
    return null;
  }

  const truncated = words.slice(0, 12).join(" ");
  const finalText = truncated.replace(DANGLING_SEPARATORS, "").trim();
  const finalWords = finalText.split(" ").filter((word) => word.length > 0);

  if (finalWords.length < 2) {
    return null;
  }

  return finalText;
}
