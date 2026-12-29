import type { CSSProperties } from "react";
import type { Status } from "@/lib/psychs/catalog";
import { cn } from "@/lib/utils";

/** One mark per status, from full to empty. All in one color: the text next to it carries the meaning. */

const COLOR = "var(--viz-1)";

const SQUARES: Record<Exclude<Status, "undetermined">, CSSProperties> = {
  psychosis: { background: "var(--viz-sev-6)", border: "1.5px solid var(--viz-sev-6)" },
  progression: { background: COLOR, border: `1.5px solid ${COLOR}` },
  persistence: { background: `linear-gradient(to right, ${COLOR} 50%, transparent 50%)`, border: `1.5px solid ${COLOR}` },
  partialRemission: { background: `color-mix(in oklab, ${COLOR} 18%, transparent)`, border: `1.5px solid ${COLOR}` },
  fullRemission: { border: `1.5px solid ${COLOR}` },
  never: { border: "1.5px solid var(--viz-context)" },
};

export function StatusMark({ status, className }: { status: Status; className?: string }) {
  if (status === "undetermined")
    return (
      <span
        aria-hidden
        className={cn("inline-flex size-3 shrink-0 items-center justify-center font-mono text-[11px] font-semibold", className)}
      >
        ?
      </span>
    );
  return <span aria-hidden className={cn("inline-block size-3 shrink-0 rounded-[3px]", className)} style={SQUARES[status]} />;
}
