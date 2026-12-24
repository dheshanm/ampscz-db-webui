import Link from "@/components/nav/app-link";
import { StatusDot } from "@/components/subject/record-grid";
import { eventLabel, parseEvent } from "@/lib/events";
import { type StatusKey } from "@/lib/status";
import { cn, SELECTED } from "@/lib/utils";

export interface TimepointItem {
  event: string;
  href: string;
  status: StatusKey;
}

/** Horizontal timepoint switcher. Events where the form has no record are dimmed but still navigable. */
export function TimepointBar({ items, current }: { items: TimepointItem[]; current: string }) {
  return (
    <nav aria-label="Timepoints" className="flex gap-1 overflow-x-auto pb-1">
      {items.map((it) => {
        const active = it.event === current;
        const empty = it.status === "none";
        return (
          <Link
            key={it.event}
            href={it.href}
            prefetch={!empty}
            title={it.event}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs whitespace-nowrap transition-colors",
              active ? cn(SELECTED, "font-medium") : "text-muted-foreground hover:bg-muted hover:text-foreground",
              empty && !active && "border-dashed text-muted-foreground/60",
            )}
          >
            {!empty && <StatusDot status={it.status} />}
            {eventLabel(it.event)}
            {parseEvent(it.event).cohort === "HC" && <span className="opacity-70">HC</span>}
          </Link>
        );
      })}
    </nav>
  );
}
