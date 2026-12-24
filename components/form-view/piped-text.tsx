"use client";

import Link from "@/components/nav/app-link";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { humanize } from "@/lib/format";
import { BLANK, refKey, type ResolvedRef, splitRefs } from "@/lib/piping";
import { scrollToId } from "@/lib/scroll-to";
import { cn } from "@/lib/utils";
import { rowId, useFormContext } from "./form-context";

/** Dictionary text with its `[variable]` references replaced by the recorded values, as in REDCap. */
export function PipedText({ text }: { text: string }) {
  const { refs } = useFormContext();
  return splitRefs(text).map((part, i) => {
    if (typeof part === "string") return part;
    const key = refKey(part);
    const ref = refs[key];
    // Not in the dictionary: prose in brackets, or a typo. Shown as written.
    return ref ? <RefValue key={i} refKey={key} value={ref} /> : key;
  });
}

function RefValue({ refKey: key, value }: { refKey: string; value: ResolvedRef }) {
  const { form, event } = useFormContext();
  const samePage = value.form === form && value.event === event;
  const className = cn(
    "cursor-help rounded-sm underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
    value.state === "blank" ? "text-muted-foreground no-underline" : "font-medium text-foreground",
    value.href && "cursor-pointer hover:decoration-solid",
  );
  const shown = (
    <>
      {value.text || BLANK}
      {value.state === "missing" && <span className="font-normal text-muted-foreground"> (missing code)</span>}
    </>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {value.href ? (
          <Link
            href={value.href}
            // A form can have hundreds of these.
            prefetch={false}
            scroll={!samePage}
            // The link may already be the current URL, which would not scroll again.
            onClick={() => samePage && scrollToId(rowId(value.name))}
            className={className}
          >
            {shown}
          </Link>
        ) : (
          <button type="button" className={cn(className, "text-left")}>
            {shown}
          </button>
        )}
      </TooltipTrigger>
      <TooltipCard className="space-y-1.5">
        <div>
          <code className="font-medium break-all">{key}</code>
          {value.label && <div className="whitespace-pre-line text-muted-foreground">{value.label}</div>}
        </div>
        <div>
          {humanize(value.form)} · {eventLabel(value.event)}
          {value.code !== undefined && (
            <>
              {" "}
              · code <code>{value.code}</code>
            </>
          )}
        </div>
        {value.state === "blank" && <div>No value recorded.</div>}
        {value.state === "missing" && <div>Missing-data code, not a real value.</div>}
        {value.href && <div className="text-muted-foreground">Click to go to this variable.</div>}
      </TooltipCard>
    </Tooltip>
  );
}
