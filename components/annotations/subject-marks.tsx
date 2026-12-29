"use client";

import { Flag, NotebookPen } from "lucide-react";
import { useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmtLocalTime } from "@/lib/format";
import { cn, SELECTED } from "@/lib/utils";
import { CLEAR_FLAG_ID, COMMENTS_PANEL_ID, type Thread, useComments } from "./comments-provider";

/** For a button that only has its icon left when the header is too narrow for the text. */
const ICON_IF_NARROW = "w-7 px-0 @min-[40rem]/header:w-auto @min-[40rem]/header:px-2.5";

/**
 * What people wrote about a subject, in the app header: its flag and comments. Both are in the panel.
 * `viewerId` is null if they have to sign in again before they can write.
 */
export function SubjectMarks({ subjectId, flag, thread, viewerId }: Thread) {
  const { show } = useComments();
  // The panel is part of the layout, which doesn't know the subject.
  useLayoutEffect(() => show({ subjectId, flag, thread, viewerId }), [show, subjectId, flag, thread, viewerId]);
  return (
    <div className="flex items-center gap-1">
      <FlagButton subjectId={subjectId} flag={flag} />
      <CommentsButton n={thread.filter((t) => t.kind === "comment").length} />
    </div>
  );
}

function CommentsButton({ n }: { n: number }) {
  const { open, setOpen } = useComments();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={COMMENTS_PANEL_ID}
          aria-label={n > 0 ? `Notes (${n})` : "Notes"}
          className={cn("tabular-nums", n === 0 && ICON_IF_NARROW, open ? SELECTED : n === 0 && "text-muted-foreground")}
          onClick={() => setOpen(!open)}
        >
          <NotebookPen />
          <span className="hidden @min-[40rem]/header:inline">Notes</span>
          {n > 0 && n}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{open ? "Close notes" : n > 0 ? "Read and write notes" : "Write a note"}</TooltipContent>
    </Tooltip>
  );
}

/** Saves nothing itself: the flag is set and cleared in the panel, where the reason for it is. */
function FlagButton({ subjectId, flag }: Pick<Thread, "subjectId" | "flag">) {
  const { write, openToRead } = useComments();

  const showFlag = () => {
    flushSync(openToRead);
    document.querySelector(`#${COMMENTS_PANEL_ID} [data-comment="${flag?.note?.id}"]`)?.scrollIntoView({ block: "center" });
    document.getElementById(CLEAR_FLAG_ID)?.focus();
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={flag ? "Flagged: show why, or clear the flag" : "Flag this subject"}
          className={cn(ICON_IF_NARROW, flag ? cn(SELECTED, "[&_svg]:fill-current") : "text-muted-foreground")}
          onClick={flag ? showFlag : () => write(subjectId, { kind: "flag" })}
        >
          <Flag />
          <span className="hidden @min-[40rem]/header:inline">{flag ? "Flagged" : "Flag"}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {flag ? (
          <span className="grid gap-0.5">
            {flag.note && <span className="line-clamp-4 wrap-anywhere">{flag.note.text}</span>}
            <span className={flag.note ? "opacity-70" : undefined}>
              Flagged by {flag.by}, {fmtLocalTime(flag.at)}
            </span>
          </span>
        ) : (
          "Flag this subject, for everyone to see"
        )}
      </TooltipContent>
    </Tooltip>
  );
}
