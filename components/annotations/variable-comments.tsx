"use client";

import { MessageSquare } from "lucide-react";
import { useParams } from "next/navigation";
import { flushSync } from "react-dom";
import type { VariableKey } from "@/lib/annotations/refs";
import { cn } from "@/lib/utils";
import { useVariableComments } from "./comments-provider";

/**
 * Number of comments on a variable at one visit. Opens the panel to read them or to add one.
 * Without any it shows up on hover (`group/row`), or not at all if `onlyCount`.
 */
export function VariableComments({
  event,
  form,
  field,
  onlyCount,
  className,
}: Omit<VariableKey, "kind"> & { onlyCount?: boolean; className?: string }) {
  const { subjectId } = useParams<{ subjectId?: string }>();
  const { shown, countOn, commentOn } = useVariableComments();
  if (!subjectId || shown?.subjectId !== subjectId) return null;
  const n = countOn({ event, field });
  if (n === 0 && (onlyCount || shown.viewerId === null)) return null;
  const text = n === 0 ? "Comment on this variable" : `${n} ${n === 1 ? "comment" : "comments"} on this variable`;
  return (
    <button
      type="button"
      onClick={(e) => {
        const button = e.currentTarget;
        const top = button.getBoundingClientRect().top;
        flushSync(() => commentOn(subjectId, { kind: "variable", event, form, field }));
        // The panel makes the page narrower, and so the text above longer: the row stays where it was.
        window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: "instant" });
      }}
      aria-label={`${text}: ${field}`}
      title={text}
      className={cn(
        "relative inline-flex shrink-0 items-center gap-0.5 rounded-sm text-[11px] tabular-nums outline-none before:absolute before:-inset-1.5 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
        n > 0 ? "font-medium" : "text-muted-foreground opacity-0 group-hover/row:opacity-100",
        className,
      )}
    >
      <MessageSquare className="size-3" />
      {n > 0 && n}
    </button>
  );
}
