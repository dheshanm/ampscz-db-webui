import { ChevronRight, Info } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { affectsDoseMeasures, fieldStates, type TimelineRow } from "@/lib/medications";
import { cn } from "@/lib/utils";
import { barFill, type Fill, FILLS, MissingChip } from "./gaps";
import { NO_DATA_SHADE } from "./last-updated";

const BAR = "h-2.5 w-6 rounded-sm";

/** Explains the bars and the "?" / "n/a" marks, but only the ones in use. */
export function Legend({ rows, updated }: { rows: TimelineRow[]; updated: string | null }) {
  const placed = rows.filter((r) => r.kind !== "undated");
  const fills = new Set(placed.map(barFill));
  const fields = rows.map((r) => ({ f: fieldStates(r.med), strong: affectsDoseMeasures(r.med) }));
  const missing = fields.filter(({ f }) => [f.dose, f.frequency, f.compliance].includes("missing"));
  const bar = (fill: Fill) => <span className={BAR} style={FILLS[fill]("var(--viz-other)")} />;

  const items: [key: string, shown: boolean, mark: ReactNode, text: ReactNode][] = [
    ["ongoing", placed.some((r) => r.ongoing), <ChevronRight key="" className="size-4" />, "Ongoing as of the last form update"],
    [
      "fade",
      placed.some((r) => r.startUnknown || r.endUnknown),
      <span key="" className={BAR} style={{ background: "linear-gradient(to right, transparent, var(--viz-other))" }} />,
      "Start or end unknown",
    ],
    ["pale", fills.has("pale"), bar("pale"), "Compliance or frequency missing"],
    ["hollow", fills.has("hollow"), bar("hollow"), "Dose missing"],
    ["hatched", fills.has("hatched"), bar("hatched"), "Medication unknown or not coded"],
    [
      "flags",
      placed.some((r) => r.flags.length > 0),
      <span key="" className={cn(BAR, "bg-(--viz-other) outline-2 outline-offset-1 outline-amber-500 outline-dashed")} />,
      "Dates to check, see the tooltip of the bar",
    ],
    [
      "after",
      updated !== null && placed.length > 0,
      <span key="" className={cn("h-4 w-6 border-l border-foreground/60", NO_DATA_SHADE)} />,
      <>After the last update ({updated}): nothing recorded yet</>,
    ],
    ["strong", missing.some((m) => m.strong), <MissingChip key="" label="Value" strong />, "Missing, and makes dose measures NA"],
    ["weak", missing.some((m) => !m.strong), <MissingChip key="" label="Value" strong={false} />, "Missing"],
    [
      "notAsked",
      fields.some(({ f }) => f.compliance === "notAsked"),
      <span key="" className="text-muted-foreground">
        n/a
      </span>,
      "Not asked for intermittent use",
    ],
  ];
  const shown = items.filter(([, used]) => used);
  if (shown.length === 0) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant="ghost">
          <Info aria-hidden /> Legend
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-[calc(100vw-1rem)] text-xs" aria-label="Legend">
        <ul className="space-y-2">
          {shown.map(([key, , mark, text]) => (
            <li key={key} className="flex items-center gap-2.5">
              <span className="flex w-7 shrink-0 justify-center">{mark}</span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
