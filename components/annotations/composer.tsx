"use client";

import type { JSONContent } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { HardBreak } from "@tiptap/extension-hard-break";
import { Mention, type MentionOptions } from "@tiptap/extension-mention";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { Placeholder, UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useParams, usePathname } from "next/navigation";
import { type CSSProperties, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { type CommentText, docToComment } from "@/lib/annotations/comment-text";
import type { Suggestion } from "@/lib/annotations/refs";
import { COMMENT_MAX, refKey } from "@/lib/annotations/validate";
import { familyByKey } from "@/lib/medications";
import { recordPathMatch, routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { type MentionAttrs, MentionList, MentionMenu } from "./mention-menu";
import { SQUARE, squareFill } from "../medications/class-square";
import { MENTION } from "./ref-link";

/** Keeps what is meant (a RefKey), also through copy and paste. The server checks it. */
const RefMention = Mention.extend<MentionOptions<Suggestion, MentionAttrs>>({
  addAttributes() {
    return {
      ref: {
        default: null,
        parseHTML: (el) => {
          try {
            return refKey.safeParse(JSON.parse(el.getAttribute("data-ref") ?? "null")).data ?? null;
          } catch {
            return null;
          }
        },
        renderHTML: ({ ref }) => ({ "data-ref": JSON.stringify(ref) }),
      },
      label: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-label"),
        renderHTML: ({ label }) => ({ "data-label": label }),
      },
      /** Only for the look: isn't sent. */
      family: {
        default: null,
        parseHTML: (el) => familyByKey(el.getAttribute("data-family"))?.key ?? null,
        renderHTML: ({ family }) => (family ? { "data-family": family } : {}),
      },
    };
  },
});

/** Shown once the text gets close to the limit. */
const COUNT_FROM = COMMENT_MAX - 500;

/** Text box for a comment. Plain text and mentions (`@`) only: pasted formatting is dropped. Loaded on demand (./comments-panel). */
export default function Composer({
  initial,
  label,
  submitLabel,
  allowEmpty = false,
  onSubmit,
  onChange,
  onCancel,
  onEscape = onCancel ?? (() => {}),
  autoFocus,
  focusRequest,
}: {
  initial?: JSONContent;
  /** Placeholder, and name for screen readers. */
  label: string;
  submitLabel: string;
  /** Submits an empty text too. */
  allowEmpty?: boolean;
  /** True if it was saved: the box is then emptied. */
  onSubmit: (comment: CommentText) => Promise<boolean>;
  onChange?: (doc: JSONContent) => void;
  onCancel?: () => void;
  /** Default: `onCancel`. Needed because the editor marks the key as handled. */
  onEscape?: () => void;
  autoFocus?: boolean;
  /** A new value moves the focus here. */
  focusRequest?: number;
}) {
  const [comment, setComment] = useState<CommentText>(() => (initial ? docToComment(initial) : { body: "", refs: [] }));
  const [menu] = useState(() => new MentionMenu());
  const [pending, startTransition] = useTransition();
  const editor = useEditor({
    // The box only exists in the browser, but Next renders client components on the server too.
    immediatelyRender: false,
    extensions: [
      Document,
      Paragraph,
      Text,
      HardBreak,
      UndoRedo,
      // Only marks the empty box. The text is in the style below: it changes, and options are read once.
      Placeholder,
      RefMention.configure({
        HTMLAttributes: { class: MENTION },
        renderHTML: ({ options, node }) => {
          const family = familyByKey(node.attrs.family);
          const square = family ? [["span", { class: SQUARE, style: `background: ${squareFill(family)}` }]] : [];
          // Together, as in ./ref-link
          return ["span", options.HTMLAttributes, ["span", { class: "whitespace-nowrap" }, ...square, "@"], node.attrs.label];
        },
        deleteTriggerWithBackspace: true,
        suggestion: menu.suggestion,
      }),
    ],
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
      setComment(docToComment(doc));
      onChange?.(doc);
    },
    onBlur: menu.close,
  });

  const { subjectId } = useParams<{ subjectId: string }>();
  const pathname = usePathname();
  const record = recordPathMatch(pathname);
  const listUrl = `/api/mentions/suggest?${new URLSearchParams({
    subject: subjectId,
    ...(record && { event: record.event, form: record.form }),
  })}`;
  useEffect(() => {
    menu.setUrl(listUrl);
  }, [menu, listUrl]);
  // Closed with an open list: the timeline must not stay dimmed.
  useEffect(() => menu.close, [menu]);

  const focused = useRef(focusRequest);
  useEffect(() => {
    if (!editor || focused.current === focusRequest) return;
    focused.current = focusRequest;
    editor.commands.focus("end");
  }, [editor, focusRequest]);

  const text = comment.body;
  const left = COMMENT_MAX - text.trim().length;
  const canSubmit = !pending && (allowEmpty || text.trim() !== "") && left >= 0;
  const submit = () => {
    if (!canSubmit) return;
    startTransition(async () => {
      if (await onSubmit(comment)) editor?.commands.clearContent(true);
    });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <MentionList menu={menu} hint={pathname === routes.medications(subjectId) ? "Or click a bar on the timeline" : undefined}>
        <div
          className={cn(
            "rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
            // The placeholder, on the empty first line.
            "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-(--placeholder)",
            pending && "opacity-60",
          )}
          style={{ "--placeholder": JSON.stringify(label) } as CSSProperties}
          // Before the editor, which would make it a line break.
          onKeyDownCapture={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              e.stopPropagation();
              submit();
            } else if (e.key === "Escape" && !menu.isOpen() && !e.defaultPrevented) {
              e.stopPropagation();
              onEscape();
            }
          }}
        >
          <EditorContent editor={editor} />
        </div>
      </MentionList>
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
