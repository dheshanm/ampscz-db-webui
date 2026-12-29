"use client";

import { Flag, NotebookPen } from "lucide-react";
import { useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmtLocalTime } from "@/lib/format";
import { cn, SELECTED } from "@/lib/utils";
import { CLEAR_FLAG_ID, NOTES_PANEL_ID, type Thread, useNotes } from "./notes-provider";

/**
 * What people wrote about a subject, in the app header: its flag and notes. One group, as both open the panel.
 * `viewerId` is null if they have to sign in again before they can write.
 */
export function SubjectMarks({ subjectId, flag, thread, viewerId }: Thread) {
  const { show } = useNotes();
  // The panel is part of the layout, which doesn't know the subject.
  useLayoutEffect(() => show({ subjectId, flag, thread, viewerId }), [show, subjectId, flag, thread, viewerId]);
  return (
    <ButtonGroup aria-label="Flag and notes">
      <FlagButton subjectId={subjectId} flag={flag} />
      <NotesButton n={thread.filter((t) => t.kind === "note").length} />
    </ButtonGroup>
  );
}

function NotesButton({ n }: { n: number }) {
  const { open, setOpen } = useNotes();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={NOTES_PANEL_ID}
          aria-label={n > 0 ? `Notes (${n})` : "Notes"}
          className={cn(
            "tabular-nums",
            n === 0 && "w-7 px-0 text-muted-foreground @min-[40rem]/header:w-auto @min-[40rem]/header:px-2.5",
            open && SELECTED,
          )}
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
  const { open, setOpen, write, openToRead, about } = useNotes();
  // With the panel open on a subject without a flag, the button first turns to flagging it.
  const showing = open && (flag !== null || about[subjectId]?.kind === "flag");

  const showFlag = () => {
    flushSync(openToRead);
    document.getElementById(CLEAR_FLAG_ID)?.focus();
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon-sm"
          aria-expanded={showing}
          aria-controls={NOTES_PANEL_ID}
          aria-label={flag ? "Flagged: show why, or clear the flag" : "Flag this subject"}
          className={cn(
            "[&_svg]:size-3.5",
            flag ? cn(SELECTED, "[&_svg]:fill-current") : "text-muted-foreground",
            // The line between the buttons belongs to this one, but is part of the other's outline too.
            open && "border-r-foreground/50 dark:border-r-foreground/50",
          )}
          onClick={() => {
            if (showing) setOpen(false);
            else if (flag) showFlag();
            else write(subjectId, { kind: "flag" });
          }}
        >
          <Flag />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {showing ? (
          "Close notes"
        ) : flag ? (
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
