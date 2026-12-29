"use client";

import type { JSONContent } from "@tiptap/core";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { docToComment } from "@/lib/annotations/comment-text";
import type { FlagMark } from "@/lib/annotations/marks";
import type { VariableKey } from "@/lib/annotations/refs";
import { isAbout, type ThreadItem } from "@/lib/annotations/thread";

export const COMMENTS_PANEL_ID = "comments-panel";
export const CLEAR_FLAG_ID = "clear-flag";

/** What the next comment is about, if not just the subject: a variable, or why the subject is flagged. */
export type About = VariableKey | { kind: "flag" };

export interface Thread {
  subjectId: string;
  flag: FlagMark | null;
  thread: ThreadItem[];
  /** Whose comments can be edited. Null if they have to sign in again before they can write. */
  viewerId: string | null;
}

interface CommentsContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Opens the panel to read, without the cursor in the text box. */
  openToRead: () => void;
  /** Opens the panel with the cursor in the text box. */
  write: (subjectId: string, about: About) => void;
  /** Whether opening the panel puts the cursor in the text box. */
  toWrite: boolean;
  /** The thread of the subject on the page, from its header. Of the previous one while a page loads. */
  shown: Thread | null;
  show: (thread: Thread) => void;
  /** Text not sent yet, by subject. Lost on reload. */
  drafts: Map<string, JSONContent>;
  /** By subject. */
  about: Record<string, About | undefined>;
  setAbout: (subjectId: string, about: About | undefined) => void;
  /** Changes when the text box should get the focus. */
  focusRequest: number;
}

interface VariableCommentsValue {
  shown: Thread | null;
  /** Opens the panel to comment on a variable. */
  commentOn: (subjectId: string, variable: VariableKey) => void;
  /** Number of comments of the shown thread on a variable. */
  countOn: (variable: Pick<VariableKey, "event" | "field">) => number;
}

const CommentsContext = createContext<CommentsContextValue | null>(null);
/** On its own, because hundreds of variables use it: they don't change when the panel opens. */
const VariableCommentsContext = createContext<VariableCommentsValue | null>(null);

/** State of the comment panel. In the layout, so that it stays open from page to page. */
export function CommentsProvider({ children }: { children: ReactNode }) {
  const [open, setOpenState] = useState(false);
  const [toWrite, setToWrite] = useState(true);
  const [shown, show] = useState<Thread | null>(null);
  const [drafts] = useState(() => new Map<string, JSONContent>());
  const [about, setAbouts] = useState<Record<string, About | undefined>>({});
  const [focusRequest, setFocusRequest] = useState(0);

  const [write] = useState(() => (subjectId: string, about: About) => {
    setAbouts((all) => ({ ...all, [subjectId]: about }));
    setToWrite(true);
    setOpenState(true);
    setFocusRequest((n) => n + 1);
  });

  const value = useMemo<CommentsContextValue>(
    () => ({
      open,
      setOpen: (next) => {
        setToWrite(true);
        setOpenState(next);
        // Without a text, a comment written later would be on a variable that was looked at long ago, or set the flag.
        if (!next)
          setAbouts((all) =>
            Object.fromEntries(
              Object.entries(all).filter(([id]) => drafts.has(id) && docToComment(drafts.get(id)!).body.trim() !== ""),
            ),
          );
      },
      openToRead: () => {
        setToWrite(false);
        setOpenState(true);
      },
      write,
      toWrite,
      shown,
      show,
      drafts,
      about,
      setAbout: (subjectId, next) => setAbouts((all) => ({ ...all, [subjectId]: next })),
      focusRequest,
    }),
    [open, write, toWrite, shown, drafts, about, focusRequest],
  );
  const variables = useMemo<VariableCommentsValue>(() => {
    const onVariables = (shown?.thread ?? []).flatMap((t) =>
      t.kind === "comment" && t.refs.some((r) => r.key.kind === "variable") ? [t] : [],
    );
    return {
      shown,
      commentOn: write,
      countOn: (variable) => onVariables.filter((c) => isAbout(c, variable)).length,
    };
  }, [shown, write]);
  return (
    <CommentsContext value={value}>
      <VariableCommentsContext value={variables}>{children}</VariableCommentsContext>
    </CommentsContext>
  );
}

export function useVariableComments(): VariableCommentsValue {
  const context = useContext(VariableCommentsContext);
  if (!context) throw new Error("useVariableComments outside CommentsProvider");
  return context;
}

export function useComments(): CommentsContextValue {
  const context = useContext(CommentsContext);
  if (!context) throw new Error("useComments outside CommentsProvider");
  return context;
}
