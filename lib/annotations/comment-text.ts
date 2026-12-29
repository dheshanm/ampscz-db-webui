/**
 * A comment is stored as plain text, not in the editor's format, so that the editor can be replaced.
 * Each paragraph and line break of the editor is a line. A mention is one U+FFFC, matched to the list
 * of references by its order: nothing that someone types can be mistaken for one.
 */
import type { JSONContent } from "@tiptap/core";
import type { RefKey } from "./refs";

export const MENTION_CHAR = "\ufffc";

export interface CommentText {
  body: string;
  /** One per MENTION_CHAR in `body`. */
  refs: RefKey[];
}

export function docToComment(doc: JSONContent): CommentText {
  const refs: RefKey[] = [];
  const inline = (node: JSONContent): string => {
    if (node.type === "hardBreak") return "\n";
    if (node.type === "mention") {
      // Pasted from somewhere else
      if (!node.attrs?.ref) return `@${node.attrs?.label ?? ""}`;
      refs.push(node.attrs.ref as RefKey);
      return MENTION_CHAR;
    }
    return (node.text ?? "").replaceAll(MENTION_CHAR, "");
  };
  const body = (doc.content ?? []).map((p) => (p.content ?? []).map(inline).join("")).join("\n");
  return { body, refs };
}

/** The text in pieces: strings, and the reference where a mention is. */
export function splitMentions<T>(text: string, refs: T[]): (string | T)[] {
  return text
    .split(MENTION_CHAR)
    .flatMap((part, i) => (i > 0 && refs[i - 1] !== undefined ? [refs[i - 1], part] : [part]))
    .filter((p) => p !== "");
}

/** On one line without links, for lists. `labels`: of the mentions, in order. */
export function commentLine(body: string, labels: string[]): string {
  const parts = splitMentions(
    body,
    labels.map((label) => ({ label })),
  );
  return parts
    .map((p) => (typeof p === "string" ? p : `@${p.label}`))
    .join("")
    .replaceAll(MENTION_CHAR, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function commentToDoc(body: string, refs: { key: RefKey; label: string; family?: string | null }[]): JSONContent {
  let used = 0;
  const line = (text: string): JSONContent => {
    const own = refs.slice(used, (used += text.split(MENTION_CHAR).length - 1));
    const content = splitMentions(text, own).map((p) =>
      typeof p === "string"
        ? { type: "text", text: p }
        : { type: "mention", attrs: { ref: p.key, label: p.label, family: p.family ?? null } },
    );
    return { type: "paragraph", content };
  };
  return { type: "doc", content: body.split("\n").map(line) };
}
