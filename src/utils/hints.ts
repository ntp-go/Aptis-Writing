// Utilities for 3 support levels: Shadowing, Fill-in (partial hide), Exam (hidden)

const KEEP_CONNECTORS = new Set([
  "hi",
  "dear",
  "best",
  "sincerely",
  "first",
  "second",
  "also",
  "however",
  "moreover",
  "although",
  "therefore",
  "because",
  "so",
  "and",
  "but",
  "in",
  "for",
  "to",
  "i",
  "my",
  "if",
]);

/**
 * Generate Level 2 (Fill-in) hint text:
 * Keeps the first 1-2 words of each sentence, key linking words, greetings/sign-offs,
 * and masks the remaining words into first-letter + underscores (e.g., "e______").
 */
export function buildFillInHint(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return "";
      const words = trimmed.split(/\s+/);

      // Very short lines (e.g., "Hi Minh,", "Best,", "An", "Football.")
      if (words.length <= 2) {
        if (/^(Hi|Dear|Best|Sincerely)\b/i.test(words[0])) {
          return words.join(" ");
        }
        return words.map((w) => maskWord(w, true)).join(" ");
      }

      let afterSentenceEnd = true;
      let sentenceWordIndex = 0;

      return words
        .map((w) => {
          const bare = w.replace(/[^a-zA-Z']/g, "").toLowerCase();
          const endsSentence = /[.!?]$/.test(w);
          let output: string;

          if (afterSentenceEnd || sentenceWordIndex <= 1 || KEEP_CONNECTORS.has(bare)) {
            output = w;
          } else {
            output = maskWord(w, false);
          }

          if (endsSentence) {
            afterSentenceEnd = true;
            sentenceWordIndex = 0;
          } else {
            afterSentenceEnd = false;
            sentenceWordIndex++;
          }
          return output;
        })
        .join(" ");
    })
    .join("\n");
}

function maskWord(word: string, keepShort: boolean): string {
  const match = word.match(/^([^a-zA-Z0-9']*)([a-zA-Z0-9']+)([^a-zA-Z0-9']*)$/);
  if (!match) return word;
  const [, pre, core, post] = match;
  if (keepShort && core.length <= 2) return word;
  if (core.length <= 1) return word;
  const visible = core.slice(0, 1);
  const blanks = "_".repeat(Math.min(Math.max(core.length - 1, 2), 6));
  return `${pre}${visible}${blanks}${post}`;
}

export interface MarkupSegment {
  text: string;
  isKeyword: boolean;
}

/**
 * Parse "**keyword**" markdown spans so UI can visually highlight
 * the 20% swappable keywords vs 80% fixed frame.
 */
export function parseBoldMarkup(markup: string): MarkupSegment[] {
  const parts: MarkupSegment[] = [];
  const regex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(markup)) !== null) {
    if (m.index > lastIndex) {
      parts.push({ text: markup.slice(lastIndex, m.index), isKeyword: false });
    }
    parts.push({ text: m[1], isKeyword: true });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < markup.length) {
    parts.push({ text: markup.slice(lastIndex), isKeyword: false });
  }
  return parts;
}
