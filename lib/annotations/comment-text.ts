/**
 * A comment is stored as plain text, not in the editor's format, so that the editor can be replaced.
 * Each paragraph and line break of the editor is a line.
 */
import type { JSONContent } from "@tiptap/core";

export function docToText(doc: JSONContent): string {
  const inline = (node: JSONContent) => (node.type === "hardBreak" ? "\n" : (node.text ?? ""));
  return (doc.content ?? []).map((p) => (p.content ?? []).map(inline).join("")).join("\n");
}

export function textToDoc(text: string): JSONContent {
  return {
    type: "doc",
    content: text.split("\n").map((line) => ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })),
  };
}
