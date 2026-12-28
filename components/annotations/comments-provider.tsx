"use client";

import type { JSONContent } from "@tiptap/core";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import type { ThreadItem } from "@/lib/annotations/thread";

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
}

const CommentsContext = createContext<CommentsContextValue | null>(null);

/** State of the comment panel. In the layout, so that it stays open from page to page. */
export function CommentsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [shown, show] = useState<Thread | null>(null);
  const [drafts] = useState(() => new Map<string, JSONContent>());
  const value = useMemo(() => ({ open, setOpen, shown, show, drafts }), [open, shown, drafts]);
  return <CommentsContext value={value}>{children}</CommentsContext>;
}

export function useComments(): CommentsContextValue {
  const context = useContext(CommentsContext);
  if (!context) throw new Error("useComments outside CommentsProvider");
  return context;
}
