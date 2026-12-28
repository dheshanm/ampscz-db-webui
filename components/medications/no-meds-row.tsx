"use client";

import { MarkText } from "@/components/mark-text";
import Link from "@/components/nav/app-link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { drugName } from "@/lib/medication-exposure";
import { hitPadding, packLines, rowExtent } from "@/lib/medication-lanes";
import {
  formatStudyDay,
  type MedRow,
  type NoMedsPeriod,
  periodText,
  positionPct,
  takenDuring,
  type TimelineRow,
  type Window,
} from "@/lib/medications";
import { cn, HIT_AREA } from "@/lib/utils";
import { HitArea } from "./hit-area";
import { LANE_REM, LINE_REM, TRACK_LABEL, TRACK_LABEL_TEXT } from "./track-labels";

/** Width kept free for the note on periods outside the window, in % of the track. */
const NOTE_PCT = 18;

/** "topiramate", and "antihistamines" for a group that lists its drugs. */
const shortName = (med: MedRow) => drugName(med).split(":")[0];

/** One entry per form: a form can give the same answer more than once. */
const perForm = ({ rows }: NoMedsPeriod) =>
  rows.filter((r, i) => rows.findIndex((o) => o.med.sourceForm === r.med.sourceForm) === i);

/**
 * As for a medication, but not widened when short: the periods often follow each
 * other closely, and would then overlap.
 */
function periodExtent(r: TimelineRow, w: Window) {
  const extent = rowExtent(r, w);
  if (r.startUnknown || !r.end.date) return extent;
  return { ...extent, right: Math.min(extent.right, Math.max(extent.left, positionPct(r.end.date, w))) };
}

/**
 * Periods for which "no meds" (code 999) was recorded. Thin outlines in no class
 * color: nothing was taken, and the answers have no effect on the measures. They
 * can contradict the bars below, which is why they share their axis.
 */
export function NoMedsRow({
  periods,
  meds,
  w,
  trackPx,
  consent,
  hrefs,
  dimmed,
}: {
  /** Dated ones, in start order. */
  periods: NoMedsPeriod[];
  /** The medications on the timeline. */
  meds: TimelineRow[];
  w: Window;
  /** Width of the track in px. */
  trackPx: number;
  consent: string | null;
  hrefs: Record<string, string>;
  dimmed: boolean;
}) {
  const placed = periods.map((period) => ({ period, extent: periodExtent(period.rows[0], w) }));
  const bars = placed.filter((p) => p.extent.outside === null);
  const notes = (["before", "after"] as const)
    .map((side) => ({ side, periods: placed.filter((p) => p.extent.outside === side).map((p) => p.period) }))
    .filter((n) => n.periods.length > 0);
  // The notes are laid out like bars, so that none covers them.
  const boxes = [
    ...bars.map(({ extent: { left, right } }) => ({ left, right, level: "" })),
    ...notes.map(({ side }) => ({
      left: side === "before" ? 0 : 100 - NOTE_PCT,
      right: side === "before" ? NOTE_PCT : 100,
      level: "",
    })),
  ];
  const lines = packLines(boxes, [""]);
  const forms = new Set(periods.flatMap((p) => p.rows.map((r) => r.med.sourceForm))).size;

  return (
    <div
      className={cn("grid border-t transition-opacity hover:bg-muted/40", dimmed && "opacity-30")}
      style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}
    >
      <div className="flex h-11 min-w-0 items-center gap-1.5 px-3">
        <span className="size-2 shrink-0 rounded-sm border border-foreground/60" />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm">No medications</div>
          <div className="truncate text-[11px] text-muted-foreground">
            Reported for {periods.length === 1 ? "1 period" : `${periods.length} periods`}
            {forms > 1 && ` on ${forms} forms`}
          </div>
        </div>
      </div>
      <div className="relative mx-2 mt-px" style={{ height: `${LANE_REM + Math.max(...lines) * LINE_REM}rem` }}>
        {bars.map(({ period, extent }, i) => (
          <PeriodBar
            key={period.key}
            period={period}
            extent={extent}
            line={lines[i]}
            hit={hitPadding(boxes, lines, i, trackPx)}
            meds={meds}
            consent={consent}
            hrefs={hrefs}
          />
        ))}
        {notes.map(({ side, periods: outside }, i) => {
          const before = side === "before";
          const text =
            outside.length === 1 ? periodText(outside[0].rows[0]) : `${outside.length} ${before ? "earlier" : "later"}`;
          return (
            <PeriodTooltip key={side} periods={outside} meds={meds} consent={consent}>
              <Link
                href={hrefs[outside[outside.length - 1].rows[0].key]}
                prefetch={false}
                className={cn(
                  "absolute hover:underline",
                  HIT_AREA,
                  "before:-inset-y-1.5",
                  TRACK_LABEL,
                  TRACK_LABEL_TEXT,
                  before ? "left-0" : "right-0",
                )}
                style={{ top: `${0.9375 + lines[bars.length + i] * LINE_REM}rem` }}
              >
                {before ? `← ${text}` : `${text} →`}
              </Link>
            </PeriodTooltip>
          );
        })}
      </div>
    </div>
  );
}

function PeriodBar({
  period,
  extent: { left, right, clippedLeft, clippedRight },
  line,
  hit,
  meds,
  consent,
  hrefs,
}: {
  period: NoMedsPeriod;
  extent: ReturnType<typeof rowExtent>;
  line: number;
  /** See hitPadding. */
  hit: { left: number; right: number };
  meds: TimelineRow[];
  consent: string | null;
  hrefs: Record<string, string>;
}) {
  const r = period.rows[0];
  const maskImage = r.startUnknown
    ? "linear-gradient(to right, transparent, black 70%)"
    : r.endUnknown
      ? "linear-gradient(to right, black 30%, transparent)"
      : undefined;
  return (
    <PeriodTooltip periods={[period]} meds={meds} consent={consent}>
      <Link
        href={hrefs[r.key]}
        prefetch={false}
        aria-label={`No medications reported, ${periodText(r)}`}
        className="absolute flex h-3.5 items-center rounded-[4px] ring-offset-1 hover:ring-2 hover:ring-foreground/40"
        style={{ top: `${0.875 + line * LINE_REM}rem`, left: `${left}%`, width: `max(2px, ${right - left}% - 1px)` }}
      >
        <HitArea {...hit} />
        <span
          className={cn(
            "h-1.5 w-full rounded-full border border-foreground/60",
            clippedLeft && "rounded-l-none border-l-0",
            clippedRight && "rounded-r-none border-r-0",
          )}
          style={{ maskImage }}
        />
      </Link>
    </PeriodTooltip>
  );
}

function PeriodTooltip({
  periods,
  meds,
  consent,
  children,
}: {
  periods: NoMedsPeriod[];
  meds: TimelineRow[];
  consent: string | null;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className="max-w-sm text-xs">
        {/* single block child: TooltipContent is inline-flex */}
        <div className="min-w-0 space-y-1">
          <NoMedsDetails periods={periods} meds={meds} consent={consent} />
          <div className="opacity-70">Click to go to {periods.length === 1 ? "this" : "the last"} entry in the source form</div>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/** The periods, the medications also recorded in them, and the source forms. */
export function NoMedsDetails({
  periods,
  meds,
  consent,
}: {
  periods: NoMedsPeriod[];
  meds: TimelineRow[];
  consent: string | null;
}) {
  return (
    <div className="space-y-1">
      <div className="font-medium">No medications reported</div>
      <ul className="space-y-0.5">
        {periods.map((p) => {
          const [r] = p.rows;
          const taken = [...new Set(takenDuring(r, meds).map((m) => shortName(m.med)))];
          // Of many periods, only the dates.
          const days = consent && periods.length <= 3 ? [r.startDay, r.endDay].filter((d) => d !== null).map(formatStudyDay) : [];
          return (
            <li key={p.key}>
              <MarkText>{periodText(r)}</MarkText>
              {days.length > 0 && <span className="opacity-70"> ({[...new Set(days)].join(" to ")})</span>}
              {taken.length > 0 && <div className="pl-3">Also recorded in this period: {taken.join(", ")}</div>}
            </li>
          );
        })}
      </ul>
      <div className="opacity-70">
        {[...new Set(periods.flatMap((p) => p.rows.map((r) => r.med.sourceForm)))].map((form) => (
          <div key={form} className="wrap-anywhere">
            {form}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The same as text, for answers without a place on a timeline. */
export function NoMedsList({ periods, hrefs }: { periods: NoMedsPeriod[]; hrefs: Record<string, string> }) {
  return (
    <ul className="list-disc pl-5 text-sm">
      {periods.map((p) => (
        <li key={p.key}>
          “No meds” {periodText(p.rows[0])}, recorded on{" "}
          {perForm(p).map((r, i) => (
            <span key={r.key}>
              {i > 0 && ", "}
              <Link href={hrefs[r.key]} prefetch={false} className="font-mono text-xs break-all hover:underline">
                {r.med.sourceForm}
              </Link>
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}
