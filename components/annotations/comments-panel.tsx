"use client";

import { Flag, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { addComment } from "@/lib/annotations/actions";
import { type VariableKey, variableLabel } from "@/lib/annotations/refs";
import { isAbout, type ThreadFlag, type ThreadItem } from "@/lib/annotations/thread";
import { fmtLocalTime } from "@/lib/format";
import { withoutScope } from "@/lib/routes";
import { Comment } from "./comment";
import { COMMENTS_PANEL_ID, type Thread, useComments, useVariableComments } from "./comments-provider";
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
  const { setOpen, shown } = useComments();
  // Opening the panel puts the cursor in the text box. Going to another subject must not: the next
  // j or k would be typed into it.
  const [focusFor, setFocusFor] = useState<string | null>(subjectId);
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

function ThreadView({ subjectId, thread, viewerId, linked, focus }: Thread & { linked: number | null; focus: boolean }) {
  const { setOpen, drafts, about, setAbout, focusRequest } = useComments();
  const { countOn } = useVariableComments();
  const variable = about[subjectId];
  const onVariable = variable ? countOn(variable) : 0;
  const here = withoutScope(usePathname(), useSearchParams().toString());

  return (
    <>
      <Items thread={thread} viewerId={viewerId} linked={linked} variable={variable} />
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-2 border-t p-4">
        {viewerId === null ? (
          <p className="text-sm text-muted-foreground">Sign out and in again to write a comment.</p>
        ) : (
          <>
            {variable && (
              <div className="grid gap-0.5 rounded-lg bg-muted/60 py-1.5 pr-1.5 pl-2.5 text-xs">
                <div className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    On <span className="font-mono font-medium">{variableLabel(variable)}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Comment on the subject instead"
                    title="Comment on the subject instead"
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
              label="Write a comment. @ mentions a medication or variable"
              submitLabel="Comment"
              onChange={(doc) => drafts.set(subjectId, doc)}
              onSubmit={async (text) => {
                const saved = await save(addComment(subjectId, text, variable ?? null, here));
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
        {flag.set ? "Flagged for review" : "Flag cleared"} by {flag.by} · {fmtLocalTime(flag.at)}
      </span>
    </p>
  );
}
