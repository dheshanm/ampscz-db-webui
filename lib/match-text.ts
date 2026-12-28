/** Searching in text that is shown: which texts match, and which part of them. Pure. */

/** The words of a search, each of which has to match. */
export const searchWords = (query: string): string[] => query.split(/\s+/).filter(Boolean);

/** Any case. A typed hyphen also finds the minus sign of the study days. */
const pattern = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("-", "[-−]"), "gi");

export const hasWord = (text: string, word: string) => pattern(word).test(text);

export interface TextPart {
  text: string;
  match: boolean;
}

/** Splits a text into the parts that match any of the words, and the rest. */
export function matchParts(text: string, words: string[]): TextPart[] {
  const hits = words
    .flatMap((w) => [...text.matchAll(pattern(w))].map((m) => [m.index, m.index + m[0].length]))
    .sort((a, b) => a[0] - b[0]);
  const parts: TextPart[] = [];
  let at = 0;
  for (const [start, end] of hits) {
    if (end <= at) continue;
    const last = parts.at(-1);
    // Overlaps or touches the one before: one mark.
    if (start <= at && last?.match) last.text += text.slice(at, end);
    else {
      if (start > at) parts.push({ text: text.slice(at, start), match: false });
      parts.push({ text: text.slice(start, end), match: true });
    }
    at = end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}
