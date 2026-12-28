"use client";

import type { JSONContent } from "@tiptap/core";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { docToComment } from "@/lib/annotations/comment-text";
import type { VariableKey } from "@/lib/annotations/refs";
import { isAbout, type ThreadItem } from "@/lib/annotations/thread";

export const COMMENTS_PANEL_ID = "comments-panel";

export interface Thread {
  subjectId: string;
  thread: ThreadItem[];
  /** Whose comments can be edited. Null if they have to sign in again before they can write. */
  viewerId: string | null;
}

interface CommentsContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The thread of the subject on the page, from its header. Of the previous one while a page loads. */
  shown: Thread | null;
  show: (thread: Thread) => void;
  /** Text not sent yet, by subject. Lost on reload. */
  drafts: Map<string, JSONContent>;
  /** The variable that the next comment is about, by subject. */
  about: Record<string, VariableKey | undefined>;
  setAbout: (subjectId: string, variable: VariableKey | undefined) => void;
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
  const [shown, show] = useState<Thread | null>(null);
  const [drafts] = useState(() => new Map<string, JSONContent>());
  const [about, setAbouts] = useState<Record<string, VariableKey | undefined>>({});
  const [focusRequest, setFocusRequest] = useState(0);

  const value = useMemo<CommentsContextValue>(
    () => ({
      open,
      setOpen: (next) => {
        setOpenState(next);
        // Without a text, a comment written later would be on a variable that was looked at long ago.
        if (!next)
          setAbouts((all) =>
            Object.fromEntries(
              Object.entries(all).filter(([id]) => drafts.has(id) && docToComment(drafts.get(id)!).body.trim() !== ""),
            ),
          );
      },
      shown,
      show,
      drafts,
      about,
      setAbout: (subjectId, variable) => setAbouts((all) => ({ ...all, [subjectId]: variable })),
      focusRequest,
    }),
    [open, shown, drafts, about, focusRequest],
  );
  const variables = useMemo<VariableCommentsValue>(() => {
    const onVariables = (shown?.thread ?? []).flatMap((t) =>
      t.kind === "comment" && t.refs.some((r) => r.key.kind === "variable") ? [t] : [],
    );
    return {
      shown,
      commentOn: (subjectId, variable) => {
        setAbouts((all) => ({ ...all, [subjectId]: variable }));
        setOpenState(true);
        setFocusRequest((n) => n + 1);
      },
      countOn: (variable) => onVariables.filter((c) => isAbout(c, variable)).length,
    };
  }, [shown]);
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
