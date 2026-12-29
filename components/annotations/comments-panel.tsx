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
import { addComment, addFlagNote, clearFlag, flagSubject, restoreFlag } from "@/lib/annotations/actions";
import type { FlagMark } from "@/lib/annotations/marks";
import type { CommentText } from "@/lib/annotations/comment-text";
import { type VariableKey, variableLabel } from "@/lib/annotations/refs";
import { isAbout, type ThreadFlag, type ThreadItem } from "@/lib/annotations/thread";
import { fmtLocalTime } from "@/lib/format";
import { withoutScope } from "@/lib/routes";
import { Comment } from "./comment";
import { CLEAR_FLAG_ID, COMMENTS_PANEL_ID, type Thread, useComments, useVariableComments } from "./comments-provider";
import { save } from "./save";

/** The editor is large, so it is only loaded once someone opens the panel. */
const Composer = dynamic(() => import("./composer"), {
  ssr: false,
  loading: () => <Skeleton className="h-28" />,
});

/**
 * Comments on the subject of the page. Beside the page where there is room for both, so that the data
 * can be read and used meanwhile; over its right side otherwise. Not a dialog: j / k keep working.
 */
export function CommentsPanel() {
  const { subjectId } = useParams<{ subjectId?: string }>();
  const { open, setOpen } = useComments();
  const router = useRouter();
  const linked = Number(useSearchParams().get("comment")) || null;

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
  const { setOpen, shown, toWrite } = useComments();
  // Opening the panel puts the cursor in the text box, unless it is to read. Going to another subject must not: the next
  // j or k would be typed into it.
  const [focusFor, setFocusFor] = useState(toWrite ? subjectId : null);
  if (focusFor !== null && focusFor !== subjectId) setFocusFor(null);

  return (
    <aside
      id={COMMENTS_PANEL_ID}
      aria-label={`Comments on ${subjectId}`}
      className="fixed inset-y-0 right-0 z-40 flex h-svh w-full shrink-0 flex-col border-l bg-background shadow-lg sm:w-96 xl:sticky xl:top-0 xl:shadow-none"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) setOpen(false);
      }}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <h2 className="text-sm font-medium">
          Comments on <span className="font-mono">{subjectId}</span>
        </h2>
        <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Close comments" onClick={() => setOpen(false)}>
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
}

function ThreadView({ subjectId, flag, thread, viewerId, linked, focus }: Thread & { linked: number | null; focus: boolean }) {
  const { setOpen, drafts, about, setAbout, focusRequest } = useComments();
  const { countOn } = useVariableComments();
  const target = about[subjectId];
  const variable = target?.kind === "variable" ? target : undefined;
  // Someone else may have flagged it or written why since the button was clicked.
  const flagging = target?.kind === "flag" && !flag;
  const addingWhy = target?.kind === "flag" && !!flag && !flag.note;
  const onVariable = variable ? countOn(variable) : 0;
  const here = withoutScope(usePathname(), useSearchParams().toString());

  const [label, submitLabel] = flagging
    ? ["Why? (optional)", "Flag"]
    : addingWhy
      ? ["Why is it flagged?", "Add"]
      : ["Write a comment. @ mentions a medication or variable", "Comment"];

  const send = (text: CommentText) => {
    if (flagging) return flagSubject(subjectId, text.body.trim() === "" ? null : text, here);
    if (addingWhy) return addFlagNote(subjectId, text, here);
    return addComment(subjectId, text, variable ?? null, here);
  };

  return (
    <>
      {flag && <FlagStatus subjectId={subjectId} flag={flag} canWrite={viewerId !== null} />}
      <Items thread={thread} viewerId={viewerId} linked={linked} variable={variable} />
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-2 border-t p-4">
        {viewerId === null ? (
          <p className="text-sm text-muted-foreground">Sign out and in again to write a comment.</p>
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
                    aria-label={flagging ? "Only comment, without flagging" : "Comment on the subject instead"}
                    title={flagging ? "Only comment, without flagging" : "Comment on the subject instead"}
                    onClick={() => setAbout(subjectId, undefined)}
                  >
                    <X />
                  </Button>
                </div>
                {onVariable > 0 && (
                  <span className="text-muted-foreground">
                    {onVariable} {onVariable === 1 ? "comment" : "comments"} on it, highlighted above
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

/** That the subject is flagged, above everything else. The note is in the thread, with the other comments. */
function FlagStatus({ subjectId, flag, canWrite }: { subjectId: string; flag: FlagMark; canWrite: boolean }) {
  const { write } = useComments();
  const [pending, startTransition] = useTransition();

  const clear = () =>
    startTransition(async () => {
      if (!(await save(clearFlag(subjectId)))) return;
      toast(`Flag of ${subjectId} cleared`, {
        action: { label: "Undo", onClick: () => void save(restoreFlag(subjectId)) },
      });
    });

  return (
    <div className="grid shrink-0 gap-2 border-b bg-muted/40 px-4 py-2.5 text-xs">
      <p className="flex items-start gap-2">
        <Flag className="mt-0.5 size-3 shrink-0 fill-current" aria-hidden />
        <span className="min-w-0 wrap-anywhere">
          <span className="font-medium">Flagged by {flag.by}</span>
          <span className="text-muted-foreground tabular-nums"> · {fmtLocalTime(flag.at)}</span>
        </span>
      </p>
      {canWrite && (
        <div className="flex gap-2">
          <Button id={CLEAR_FLAG_ID} variant="outline" size="xs" disabled={pending} onClick={clear}>
            {pending && <Spinner />}
            Clear flag
          </Button>
          {!flag.note && (
            <Button variant="ghost" size="xs" onClick={() => write(subjectId, { kind: "flag" })}>
              Say why
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Items({
  thread,
  viewerId,
  linked,
  variable,
}: {
  thread: ThreadItem[];
  viewerId: string | null;
  linked: number | null;
  variable: VariableKey | undefined;
}) {
  const list = useRef<HTMLDivElement>(null);
  /** The linked comment that was scrolled to already. */
  const scrolledTo = useRef<number | null>(null);
  const newest = thread.at(-1)?.id;

  // To the linked comment once, else to the newest, which is just above the text box.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const target = linked !== scrolledTo.current && el.querySelector(`[data-comment="${linked}"]`);
    if (target) {
      scrolledTo.current = linked;
      target.scrollIntoView({ block: "center" });
    } else el.scrollTop = el.scrollHeight;
  }, [linked, newest]);

  // To the latest comment on the variable
  useEffect(() => {
    if (variable) [...(list.current?.querySelectorAll("[data-marked]") ?? [])].at(-1)?.scrollIntoView({ block: "center" });
  }, [variable]);

  if (thread.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No comments yet</EmptyTitle>
          <EmptyDescription>Each comment links to the page it was written on.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div ref={list} className="min-h-0 flex-1 overflow-y-auto">
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-1 p-2">
        {thread.map((item) => (
          <li key={item.id}>
            {item.kind === "flag" ? (
              <FlagChange flag={item} />
            ) : (
              <Comment
                comment={item}
                own={item.authorId === viewerId}
                linked={item.id === linked}
                marked={variable !== undefined && isAbout(item, variable)}
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function FlagChange({ flag }: { flag: ThreadFlag }) {
  return (
    <p className="flex items-start gap-2 px-2 py-1 text-xs text-muted-foreground">
      <Flag className={flag.set ? "mt-0.5 size-3 shrink-0 fill-current" : "mt-0.5 size-3 shrink-0"} aria-hidden />
      <span>
        {flag.set ? "Flagged" : "Flag cleared"} by {flag.by} · {fmtLocalTime(flag.at)}
      </span>
    </p>
  );
}
