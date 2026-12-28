"use client";

import type { JSONContent } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { HardBreak } from "@tiptap/extension-hard-break";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { Placeholder, UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { docToText } from "@/lib/annotations/comment-text";
import { COMMENT_MAX } from "@/lib/annotations/validate";
import { cn } from "@/lib/utils";

/** Shown once the text gets close to the limit. */
const COUNT_FROM = COMMENT_MAX - 500;

/** Text box for a comment. Plain text only: pasted formatting is dropped. Loaded on demand (./comments-panel). */
export default function Composer({
  initial,
  label,
  submitLabel,
  onSubmit,
  onChange,
  onCancel,
  autoFocus,
}: {
  initial?: JSONContent;
  /** Placeholder, and name for screen readers. */
  label: string;
  submitLabel: string;
  /** True if it was saved: the box is then emptied. */
  onSubmit: (text: string) => Promise<boolean>;
  onChange?: (doc: JSONContent) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(() => (initial ? docToText(initial) : ""));
  const [pending, startTransition] = useTransition();
  const editor = useEditor({
    // The box only exists in the browser, but Next renders client components on the server too.
    immediatelyRender: false,
    extensions: [Document, Paragraph, Text, HardBreak, UndoRedo, Placeholder.configure({ placeholder: label })],
    content: initial,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        class: "max-h-64 min-h-16 overflow-y-auto px-2.5 py-2 text-sm wrap-anywhere whitespace-pre-wrap outline-none",
      },
    },
    onUpdate: ({ editor }) => {
      const doc = editor.getJSON();
      setText(docToText(doc));
      onChange?.(doc);
    },
  });

  const left = COMMENT_MAX - text.trim().length;
  const canSubmit = !pending && text.trim() !== "" && left >= 0;
  const submit = () => {
    if (!canSubmit) return;
    startTransition(async () => {
      if (await onSubmit(text)) editor?.commands.clearContent(true);
    });
  };

  return (
    <div className="grid gap-2">
      <div
        className={cn(
          "rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
          // The placeholder is an attribute of the empty first line.
          "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
          pending && "opacity-60",
        )}
        // Before the editor, which would make it a line break.
        onKeyDownCapture={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.stopPropagation();
            submit();
          } else if (e.key === "Escape" && onCancel) {
            e.stopPropagation();
            onCancel();
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={!canSubmit} onClick={submit}>
          {pending && <Spinner />}
          {submitLabel}
        </Button>
        {onCancel && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        )}
        {text.length > COUNT_FROM ? (
          <span className={cn("ml-auto text-xs tabular-nums", left < 0 ? "text-destructive" : "text-muted-foreground")}>
            {left < 0 ? `${-left} characters too many` : `${left} characters left`}
          </span>
        ) : (
          <span className="ml-auto text-xs text-muted-foreground">
            <Kbd>⌘</Kbd> / <Kbd>Ctrl</Kbd> <Kbd>↵</Kbd>
          </span>
        )}
      </div>
    </div>
  );
}
