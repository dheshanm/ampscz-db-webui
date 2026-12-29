"use client";

import type { JSONContent } from "@tiptap/core";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { docToNote } from "@/lib/annotations/note-text";
import type { FlagMark } from "@/lib/annotations/marks";
import type { VariableKey } from "@/lib/annotations/refs";
import { isAbout, type ThreadItem } from "@/lib/annotations/thread";

export const NOTES_PANEL_ID = "notes-panel";
export const CLEAR_FLAG_ID = "clear-flag";

/** What the next note is about, if not just the subject: a variable, or why the subject is flagged. */
export type About = VariableKey | { kind: "flag" };

export interface Thread {
  subjectId: string;
  flag: FlagMark | null;
  thread: ThreadItem[];
  /** Whose notes can be edited. Null if they have to sign in again before they can write. */
  viewerId: string | null;
}

interface NotesContextValue {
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

interface VariableNotesValue {
  shown: Thread | null;
  /** Opens the panel to note on a variable. */
  noteOn: (subjectId: string, variable: VariableKey) => void;
  /** Number of notes of the shown thread on a variable. */
  countOn: (variable: Pick<VariableKey, "event" | "field">) => number;
}

const NotesContext = createContext<NotesContextValue | null>(null);
/** On its own, because hundreds of variables use it: they don't change when the panel opens. */
const VariableNotesContext = createContext<VariableNotesValue | null>(null);

/** State of the note panel. In the layout, so that it stays open from page to page. */
export function NotesProvider({ children }: { children: ReactNode }) {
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

  const value = useMemo<NotesContextValue>(
    () => ({
      open,
      setOpen: (next) => {
        setToWrite(true);
        setOpenState(next);
        // Without a text, a note written later would be on a variable that was looked at long ago, or set the flag.
        if (!next)
          setAbouts((all) =>
            Object.fromEntries(
              Object.entries(all).filter(([id]) => drafts.has(id) && docToNote(drafts.get(id)!).body.trim() !== ""),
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
  const variables = useMemo<VariableNotesValue>(() => {
    const onVariables = (shown?.thread ?? []).flatMap((t) =>
      t.kind === "note" && t.refs.some((r) => r.key.kind === "variable") ? [t] : [],
    );
    return {
      shown,
      noteOn: write,
      countOn: (variable) => onVariables.filter((c) => isAbout(c, variable)).length,
    };
  }, [shown, write]);
  return (
    <NotesContext value={value}>
      <VariableNotesContext value={variables}>{children}</VariableNotesContext>
    </NotesContext>
  );
}

export function useVariableNotes(): VariableNotesValue {
  const context = useContext(VariableNotesContext);
  if (!context) throw new Error("useVariableNotes outside NotesProvider");
  return context;
}

export function useNotes(): NotesContextValue {
  const context = useContext(NotesContext);
  if (!context) throw new Error("useNotes outside NotesProvider");
  return context;
}
