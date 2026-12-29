"use client";

import { Flag, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useMediaQuery } from "@/hooks/use-media-query";
import { addNote, addFlagNote, clearFlag, flagSubject, restoreFlag } from "@/lib/annotations/actions";
import type { FlagMark } from "@/lib/annotations/marks";
import type { NoteText } from "@/lib/annotations/note-text";
import { type VariableKey, variableLabel } from "@/lib/annotations/refs";
import { isAbout, repeats, type ThreadItem, type ThreadNote } from "@/lib/annotations/thread";
import { fmtLocalTime } from "@/lib/format";
import { withoutScope } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { highlight, Note, NoteBody, NoteEditor, NoteMenu, NoteMeta, NotePlace, NoteTime } from "./note";
import { BESIDE_PAGE, DockedNotes } from "./docked-notes";
import { CLEAR_FLAG_ID, NOTES_PANEL_ID, type Thread, useNotes, useVariableNotes } from "./notes-provider";
import { save } from "./save";

/** The editor is large, so it is only loaded once someone opens the panel. */
const Composer = dynamic(() => import("./composer"), {
  ssr: false,
  loading: () => <Skeleton className="h-28" />,
});

/**
 * Notes on the subject of the page. Beside the page where there is room for both, so that the data
 * can be read and used meanwhile, with an edge to drag; over its right side otherwise. Not a dialog: j / k keep working.
 */
export function NotesPanel() {
  const { subjectId } = useParams<{ subjectId?: string }>();
  const { open, setOpen } = useNotes();
  const router = useRouter();
  const linked = Number(useSearchParams().get("note")) || null;

  useEffect(() => {
    if (linked) setOpen(true);
  }, [linked, setOpen]);

  // What others wrote since the page was loaded.
  useEffect(() => {
    if (open) router.refresh();
  }, [open, router]);

  return open && subjectId ? <OpenPanel subjectId={subjectId} linked={linked} /> : null;
}

function OpenPanel({ subjectId, linked }: { subjectId: string; linked: number | null }) {
  const { setOpen, shown, toWrite } = useNotes();
  // Opening the panel puts the cursor in the text box, unless it is to read. Going to another subject must not: the next
  // j or k would be typed into it.
  const [focusFor, setFocusFor] = useState(toWrite ? subjectId : null);
  if (focusFor !== null && focusFor !== subjectId) setFocusFor(null);
  const docked = useMediaQuery(BESIDE_PAGE);

  const panel = (
    <aside
      id={NOTES_PANEL_ID}
      aria-label={`Notes on ${subjectId}`}
      className={cn(
        "flex h-svh flex-col bg-background",
        docked ? "sticky top-0" : "fixed inset-y-0 right-0 z-40 w-full border-l shadow-lg sm:w-96",
      )}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) setOpen(false);
      }}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <h2 className="text-sm font-medium">
          Notes on <span className="font-mono">{subjectId}</span>
        </h2>
        <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Close notes" onClick={() => setOpen(false)}>
          <X />
        </Button>
      </div>
      {shown?.subjectId === subjectId ? (
        <ThreadView key={subjectId} {...shown} linked={linked} focus={focusFor === subjectId} />
      ) : (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      )}
    </aside>
  );
  return docked ? <DockedNotes>{panel}</DockedNotes> : panel;
}

function ThreadView({ subjectId, flag, thread, viewerId, linked, focus }: Thread & { linked: number | null; focus: boolean }) {
  const { setOpen, drafts, about, setAbout, focusRequest } = useNotes();
  const { countOn } = useVariableNotes();
  const target = about[subjectId];
  const variable = target?.kind === "variable" ? target : undefined;
  // Someone else may have flagged it or written why since the button was clicked.
  const flagging = target?.kind === "flag" && !flag;
  const addingWhy = target?.kind === "flag" && !!flag && !flag.note;
  const why = thread.find((t): t is ThreadNote => t.kind === "note" && t.id === flag?.note?.id);
  const onVariable = variable ? countOn(variable) : 0;
  const here = withoutScope(usePathname(), useSearchParams().toString());

  const [label, submitLabel] = flagging
    ? ["Why? (optional)", "Flag"]
    : addingWhy
      ? ["Why is it flagged?", "Add note"]
      : ["Write a note. @ mentions a medication or variable", "Add note"];

  const send = (text: NoteText) => {
    if (flagging) return flagSubject(subjectId, text.body.trim() === "" ? null : text, here);
    if (addingWhy) return addFlagNote(subjectId, text, here);
    return addNote(subjectId, text, variable ?? null, here);
  };

  return (
    <>
      {flag && (
        <FlagStatus
          key={why?.id}
          subjectId={subjectId}
          flag={flag}
          why={why}
          viewerId={viewerId}
          linked={why !== undefined && why.id === linked}
          marked={why !== undefined && variable !== undefined && isAbout(why, variable)}
        />
      )}
      <Items thread={thread} flagNoteId={why?.id} viewerId={viewerId} linked={linked} variable={variable} />
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-2 border-t p-4">
        {viewerId === null ? (
          <p className="text-sm text-muted-foreground">Sign out and in again to write a note.</p>
        ) : (
          <>
            {(variable || flagging || addingWhy) && (
              <div className="grid gap-0.5 rounded-lg bg-muted/60 py-1.5 pr-1.5 pl-2.5 text-xs">
                <div className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {variable ? (
                      <>
                        On <span className="font-mono font-medium">{variableLabel(variable)}</span>
                      </>
                    ) : (
                      <>
                        {flagging ? "Flag" : "Why"} <span className="font-mono font-medium">{subjectId}</span>
                        {flagging ? ", for everyone to see" : " is flagged"}
                      </>
                    )}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={flagging ? "Only add a note, without flagging" : "Add a note on the subject instead"}
                    title={flagging ? "Only add a note, without flagging" : "Add a note on the subject instead"}
                    onClick={() => setAbout(subjectId, undefined)}
                  >
                    <X />
                  </Button>
                </div>
                {onVariable > 0 && (
                  <span className="text-muted-foreground">
                    {onVariable} {onVariable === 1 ? "note" : "notes"} on it, highlighted above
                  </span>
                )}
              </div>
            )}
            <Composer
              autoFocus={focus}
              initial={drafts.get(subjectId)}
              focusRequest={focusRequest}
              onEscape={() => setOpen(false)}
              label={label}
              submitLabel={submitLabel}
              allowEmpty={flagging}
              onChange={(doc) => drafts.set(subjectId, doc)}
              onSubmit={async (text) => {
                const saved = await save(send(text));
                if (saved) {
                  drafts.delete(subjectId);
                  setAbout(subjectId, undefined);
                }
                return saved;
              }}
            />
          </>
        )}
      </div>
    </>
  );
}

const dayOf = (iso: string) => fmtLocalTime(iso).slice(0, 10);

/**
 * That the subject is flagged and `why`, above everything else. This is the only place that shows the note
 * while the subject is flagged; the thread has it once the flag is cleared.
 */
function FlagStatus({
  subjectId,
  flag,
  why,
  viewerId,
  linked,
  marked,
}: {
  subjectId: string;
  flag: FlagMark;
  why: ThreadNote | undefined;
  viewerId: string | null;
  linked: boolean;
  marked: boolean;
}) {
  const { write } = useNotes();
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();

  const clear = () =>
    startTransition(async () => {
      if (!(await save(clearFlag(subjectId)))) return;
      toast(`Flag of ${subjectId} cleared`, {
        action: { label: "Undo", onClick: () => void save(restoreFlag(subjectId)) },
      });
    });

  return (
    <div
      className={cn(
        "grid shrink-0 grid-cols-[minmax(0,1fr)] gap-1 border-b bg-muted/40 px-4 py-2",
        highlight({ linked, marked }),
      )}
    >
      <div className="flex items-start gap-1">
        <NoteMeta>
          <span className="font-medium text-foreground">
            <Flag className="mr-1.5 mb-0.5 inline size-3 fill-current" aria-hidden />
            Flagged by {flag.by}
          </span>
          {why?.flagNote === "set" ? (
            <>
              <NoteTime note={why} />
              <NotePlace note={why} />
            </>
          ) : (
            <span className="whitespace-nowrap tabular-nums">{fmtLocalTime(flag.at)}</span>
          )}
        </NoteMeta>
        {viewerId !== null && !why && (
          <Button variant="ghost" size="xs" onClick={() => write(subjectId, { kind: "flag" })}>
            Say why
          </Button>
        )}
        {viewerId !== null && (
          <Button id={CLEAR_FLAG_ID} variant="outline" size="xs" aria-label="Clear flag" disabled={pending} onClick={clear}>
            {pending && <Spinner />}
            Clear
          </Button>
        )}
        {why && !editing && <NoteMenu note={why} own={why.authorId === viewerId} onEdit={() => setEditing(true)} />}
      </div>
      {why && editing && <NoteEditor note={why} onClose={() => setEditing(false)} />}
      {why && !editing && (
        // A long one scrolls, to leave room for the thread. The height cuts a line in half, or it would seem to end there.
        <div className="max-h-42.5 overflow-y-auto text-sm">
          <NoteBody note={why} />
        </div>
      )}
      {why?.flagNote === "added" && (
        <NoteMeta>
          <span>
            Added {why.author !== flag.by && `by ${why.author} `}
            <NoteTime note={why} timeOnly={dayOf(why.at) === dayOf(flag.at)} />
          </span>
          <NotePlace note={why} />
        </NoteMeta>
      )}
    </div>
  );
}

function Items({
  thread,
  flagNoteId,
  viewerId,
  linked,
  variable,
}: {
  thread: ThreadItem[];
  /** The note that is shown with the flag instead. */
  flagNoteId: number | undefined;
  viewerId: string | null;
  linked: number | null;
  variable: VariableKey | undefined;
}) {
  const list = useRef<HTMLDivElement>(null);
  /** The linked note that was scrolled to already. */
  const scrolledTo = useRef<number | null>(null);
  const newest = thread.at(-1)?.id;

  // To the linked note once, else to the newest, which is just above the text box.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const target = linked !== scrolledTo.current && el.querySelector(`[data-note="${linked}"]`);
    if (target) {
      scrolledTo.current = linked;
      target.scrollIntoView({ block: "center" });
    } else el.scrollTop = el.scrollHeight;
  }, [linked, newest]);

  // To the latest note on the variable
  useEffect(() => {
    if (variable) [...(list.current?.querySelectorAll("[data-marked]") ?? [])].at(-1)?.scrollIntoView({ block: "center" });
  }, [variable]);

  /** Shown above, with the flag: only a line here. */
  const inFull = (item: ThreadItem) => item.kind === "note" && item.id === flagNoteId;

  if (thread.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No notes yet</EmptyTitle>
          <EmptyDescription>Each note links to the page it was written on.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div ref={list} className="min-h-0 flex-1 overflow-y-auto">
      <ol className="grid grid-cols-[minmax(0,1fr)] p-2">
        {thread.map((item, i) => {
          if (item.kind === "flag" || inFull(item))
            return (
              <li key={item.id}>
                <FlagLine item={item} />
              </li>
            );
          const above = thread.at(i - 1);
          const repeated = repeats(i === 0 || !above || inFull(above) ? undefined : above, item, dayOf);
          return (
            <li key={item.id} className={i > 0 && !repeated.author ? "mt-2" : undefined}>
              <Note
                note={item}
                own={item.authorId === viewerId}
                linked={item.id === linked}
                marked={variable !== undefined && isAbout(item, variable)}
                repeated={repeated}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A change of the flag, or the note that says why, without its text. */
function FlagLine({ item }: { item: ThreadItem }) {
  const cleared = item.kind === "flag" && !item.set;
  const what = cleared ? "Flag cleared" : item.kind === "note" && item.flagNote === "added" ? "Why it was flagged," : "Flagged";
  return (
    <p className="px-2 py-1 text-xs wrap-anywhere text-muted-foreground">
      <Flag className={cn("mr-1.5 mb-0.5 inline size-3", !cleared && "fill-current")} aria-hidden />
      {what} by {item.kind === "flag" ? item.by : item.author} · {fmtLocalTime(item.at)}
    </p>
  );
}
