"use client";

import { Flag, Link2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "@/components/nav/app-link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteNote, editNote } from "@/lib/annotations/actions";
import { noteToDoc, splitMentions } from "@/lib/annotations/note-text";
import { pageLabel } from "@/lib/annotations/page-label";
import type { ThreadNote } from "@/lib/annotations/thread";
import { fmtLocalTime } from "@/lib/format";
import { pickScope, withNote, withScope } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { RefLink } from "./ref-link";
import { save } from "./save";

const Composer = dynamic(() => import("./composer"), { ssr: false });

const mentionsIn = (note: ThreadNote) => note.refs.filter((r) => r.inline);

/** The text of a note, with links to what it mentions. */
export function NoteBody({ note }: { note: ThreadNote }) {
  return (
    <p className="wrap-anywhere whitespace-pre-wrap">
      {splitMentions(note.body, mentionsIn(note)).map((part, i) =>
        typeof part === "string" ? part : <RefLink key={i} to={part} writtenOn={note.path} />,
      )}
    </p>
  );
}

/** Look of a note that the URL points to, or that is about the variable that is being noted on. */
export const highlight = ({ linked, marked }: { linked: boolean; marked: boolean }) =>
  cn(marked && "bg-muted/60", linked && "bg-primary/5 ring-2 ring-primary/60 ring-inset");

const aboutOf = (note: ThreadNote) => note.refs.find((r) => !r.inline);

/** What the note is about: a variable, or else the page it was written on. */
export function NotePlace({ note }: { note: ThreadNote }) {
  const about = aboutOf(note);
  const scope = pickScope(Object.fromEntries(useSearchParams()));
  // The variable is on that page.
  if (about) return <RefLink to={about} writtenOn={note.path} />;
  return (
    <Link href={withScope(note.path, scope)} title="The page this was written on" className="hover:underline">
      {pageLabel(note.path)}
    </Link>
  );
}

export function NoteEditor({ note, onClose }: { note: ThreadNote; onClose: () => void }) {
  return (
    <Composer
      autoFocus
      initial={noteToDoc(note.body, mentionsIn(note))}
      label="Edit note"
      submitLabel="Save"
      onCancel={onClose}
      onSubmit={async (text) => {
        const saved = await save(editNote(note.id, text));
        if (saved) onClose();
        return saved;
      }}
    />
  );
}

/** Who, when and where, above a note. Each part moves to the next line as a whole. */
export function NoteMeta({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 py-1 text-xs wrap-anywhere text-muted-foreground">
      {children}
    </div>
  );
}

/** "2026-12-28 15:24", or only the time of day. */
export function NoteTime({ note, timeOnly = false }: { note: ThreadNote; timeOnly?: boolean }) {
  const at = fmtLocalTime(note.at);
  return (
    <span className="whitespace-nowrap">
      <time dateTime={note.at} title={timeOnly ? at : undefined} className="tabular-nums">
        {timeOnly ? at.slice(11) : at}
      </time>
      {note.editedAt && <span title={`Edited ${fmtLocalTime(note.editedAt)}`}> · edited</span>}
    </span>
  );
}

/**
 * `own`: written by the viewer, who can then edit and delete it. `linked`: the URL points to it.
 * `marked`: about the variable that is being noted on. `repeated`: what the note above says already.
 */
export function Note({
  note,
  own,
  linked,
  marked,
  repeated,
}: {
  note: ThreadNote;
  own: boolean;
  linked: boolean;
  marked: boolean;
  repeated: { author: boolean; day: boolean };
}) {
  const [editing, setEditing] = useState(false);
  return (
    <article
      data-note={note.id}
      data-marked={marked || undefined}
      className={cn("rounded-lg px-2 py-1 text-sm", highlight({ linked, marked }))}
    >
      {/* All in one line, if it fits. */}
      <div className="flex items-start gap-1">
        <NoteMeta>
          <span className={repeated.author ? "sr-only" : "text-sm/4 font-medium text-foreground"}>{note.author}</span>
          <NoteTime note={note} timeOnly={repeated.day} />
          {note.flagNote && (
            <span>
              <Flag className="mb-0.5 inline size-3 fill-current" aria-hidden />{" "}
              {note.flagNote === "set" ? "Flagged" : "Why it was flagged"}
            </span>
          )}
          <NotePlace note={note} />
        </NoteMeta>
        {!editing && <NoteMenu note={note} own={own} onEdit={() => setEditing(true)} />}
      </div>
      {editing ? <NoteEditor note={note} onClose={() => setEditing(false)} /> : <NoteBody note={note} />}
    </article>
  );
}

export function NoteMenu({ note, own, onEdit }: { note: ThreadNote; own: boolean; onEdit: () => void }) {
  const about = aboutOf(note);
  // The page that a link to the note opens. A variable is found by its own link, unless the form no longer has it.
  const path = about && !about.problem ? about.path : note.path;
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + withNote(path, note.id));
      toast("Link copied");
    } catch {
      toast.error("The browser doesn't allow copying here.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`More for the note by ${note.author}`}
            className="shrink-0 text-muted-foreground"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          // The focus goes to the text box or the dialog instead.
          onCloseAutoFocus={(e) => (own ? e.preventDefault() : undefined)}
        >
          <DropdownMenuItem onSelect={() => void copyLink()}>
            <Link2 /> Copy link
          </DropdownMenuItem>
          {own && (
            <>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                <Trash2 /> Delete…
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription>
              It disappears for everyone. You can&apos;t bring it back from here.
              {note.flagNote && " This doesn't change the flag."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={() => startTransition(async () => void (await save(deleteNote(note.id))))}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
