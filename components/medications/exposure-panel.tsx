"use client";

import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  CLASS_KEYS,
  CLASS_PREFIXES,
  type ClassExposure,
  type DoseTable,
  EXPOSURE_CLASSES,
  type ExposureClass,
  type ExposureMeasures,
  exposureOf,
  type Measure,
  type Reason,
  reasonTexts,
  type Use,
} from "@/lib/medication-exposure";
import { classFamily, formatDay, formatPeriod, formatStudyDay, studyDay, type Window } from "@/lib/medications";
import { fmtDayDose, fmtTotal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BreakdownTooltip, DayDoseBreakdown, DaysBreakdown, DoseBreakdown, FirstUse, UseList } from "./breakdown";
import { DateInput } from "./date-input";

export interface RangeLength {
  /** "343 days" */
  text: string;
  /** What is counted. */
  title: string;
}

export interface Jump {
  key: string;
  label: string;
  date: string;
}

const CLASS_LABELS = {
  ap: "Antipsychotic",
  ad: "Antidepressant",
  bzd: "Benzodiazepine",
  ms: "Mood stabilizer",
  stim: "Stimulant",
};

/** Three cards side by side need the wider breakpoint; two are comfortable at lg. */
const CARD_GRID: Record<number, string> = {
  2: "divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0",
  3: "divide-y xl:grid-cols-3 xl:divide-x xl:divide-y-0",
};

export function ExposurePanel({
  date,
  from,
  length,
  bounds,
  consent,
  jumps,
  context,
  measures: m,
  neverUsed,
  table,
  onDate,
  onFrom,
  onTable,
}: {
  /** The selected range: the measures are about this date, */
  date: string;
  /** and the cumulative ones count from this day on. null = from the first record. */
  from: string | null;
  /** Days in the range. null = there is no start to count from. */
  length: RangeLength | null;
  /** Dates that can be selected. */
  bounds: Window;
  consent: string | null;
  jumps: Jump[];
  /** Where the date lies among the visits: "between M12 and M18". */
  context: string | null;
  measures: ExposureMeasures;
  /**
   * Classes that are "never" on every date, shown in one line. Not judged on the
   * selected date: the page must not jump while the slider is dragged.
   */
  neverUsed: Record<ExposureClass, boolean>;
  table: DoseTable;
  onDate: (date: string) => void;
  onFrom: (date: string | null) => void;
  onTable: (table: DoseTable) => void;
}) {
  const on = `${formatDay(date)}${consent ? ` (${formatStudyDay(studyDay(date, consent))})` : ""}`;
  const over = from ? formatPeriod({ start: from, end: date }) : `Up to ${on}`;
  // A class the subject never took gets one line below, not a card of zeros.
  const shown = EXPOSURE_CLASSES.filter((c) => !neverUsed[c.key]);
  const unused = EXPOSURE_CLASSES.filter((c) => neverUsed[c.key]);
  return (
    <section className="rounded-lg border text-sm" aria-label="Derived measures for the selected range">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 font-medium" role="group" aria-label="Selected range">
          From
          {/* Always there: the page must not jump when a start is set. */}
          <Button
            size="xs"
            variant={from ? "outline" : "secondary"}
            aria-pressed={!from}
            title="Count the cumulative measures from the first record on, as in medication_derived"
            onClick={() => onFrom(null)}
          >
            First record
          </Button>
          <DateInput label="Start of the selected range" date={from} w={{ start: bounds.start, end: date }} onDate={onFrom} />
          to
          <DateInput label="End of the selected range" date={date} w={bounds} onDate={onDate} />
          {/* Fixed width, like the study day next to it. */}
          <span className="min-w-18 text-xs whitespace-nowrap tabular-nums" title={length?.title}>
            {length?.text}
          </span>
        </div>
        {/* Fixed width: the buttons must not move while the slider is dragged. */}
        <span className={cn("whitespace-nowrap text-muted-foreground tabular-nums", context ? "min-w-68" : "min-w-20")}>
          {consent && formatStudyDay(studyDay(date, consent))}
          {context && <span className="ml-2 text-xs">{context}</span>}
        </span>
        <div className="flex flex-wrap gap-1">
          {jumps.map((j) => (
            <Button
              key={j.key}
              size="xs"
              variant={j.date === date ? "default" : "outline"}
              aria-pressed={j.date === date}
              title={`${j.key}: ${j.date}`}
              onClick={() => onDate(j.date)}
            >
              {j.label}
            </Button>
          ))}
        </div>
      </div>

      {shown.length > 0 && (
        <div className={cn("grid", CARD_GRID[shown.length])}>
          {shown.map((c) => (
            <ClassCard
              key={c.key}
              label={c.label}
              unit={`${c.reference}-equivalent mg`}
              tableNote={c.key === "ap" ? (table === "leucht" ? "Leucht table" : "standard table") : undefined}
              color={classFamily(c.medClass).color}
              e={exposureOf(m, c.key, table)}
              uses={m.uses[c.key]}
              on={on}
              over={over}
              ranged={from !== null}
              inPipeline={c.inPipeline}
            >
              {/* Only the antipsychotics have a choice of table. */}
              {c.key === "ap" && (
                <ToggleGroup
                  type="single"
                  size="sm"
                  variant="outline"
                  spacing={0}
                  value={table}
                  onValueChange={(v) => v && onTable(v as DoseTable)}
                  aria-label="Dose equivalence table"
                >
                  <ToggleGroupItem value="standard">Standard</ToggleGroupItem>
                  <ToggleGroupItem value="leucht">Leucht</ToggleGroupItem>
                </ToggleGroup>
              )}
            </ClassCard>
          ))}
        </div>
      )}
      {unused.length > 0 && (
        <div className={cn("flex flex-wrap gap-x-6 gap-y-1 px-3 py-2 text-xs", shown.length > 0 && "border-t")}>
          {unused.map((c) => (
            <span key={c.key} className="flex items-center gap-1.5">
              <span className="size-2 rounded-sm" style={{ background: classFamily(c.medClass).color }} />
              <span className="text-muted-foreground">{c.label} exposure</span>
              <span className="font-medium">never</span>
              <span className="text-muted-foreground">· all measures 0</span>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t px-3 py-2 text-xs">
        <span className="font-medium">Taking on this date</span>
        {CLASS_KEYS.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm" style={{ background: classFamily(CLASS_PREFIXES[k]).color }} />
            <span className="text-muted-foreground">{CLASS_LABELS[k]}</span>
            <Value
              title={CLASS_LABELS[k]}
              when={on}
              color={classFamily(CLASS_PREFIXES[k]).color}
              measure={m.current[k]}
              format={(v) => (v ? "yes" : "no")}
              className="min-w-5"
            >
              {m.current[k].value === 1 && <UseList dose uses={m.uses[k].filter((u) => u.state.active)} />}
            </Value>
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Any psychotropic so far</span>
          <Value
            title="Any psychotropic"
            when={`Up to ${on}`}
            measure={m.everPsychotropic}
            format={(v) => (v ? "yes" : "no")}
            className="min-w-5"
          >
            {m.everPsychotropic.value === 1 && <FirstUse uses={m.uses} />}
          </Value>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Age at first</span>
          {m.everPsychotropic.value === 0 ? (
            <span className="min-w-10" title="Never prescribed">
              —
            </span>
          ) : (
            <Value
              title="Age at first psychotropic"
              when={`Up to ${on}`}
              measure={m.ageFirstPsychotropic}
              format={(v) => `${v.toFixed(1)} y`}
              className="min-w-10"
            >
              {m.everPsychotropic.value === 1 && <FirstUse uses={m.uses} />}
            </Value>
          )}
        </span>
      </div>
    </section>
  );
}

/** Subtle for a value, amber for an NA: both open a tooltip. */
const UNDERLINE = "underline decoration-dotted underline-offset-2";

function Value<T>({
  title,
  when,
  unit,
  color,
  measure,
  format,
  className,
  known,
  children,
}: {
  /** Heading of the tooltip: which measure, and for which date. */
  title: string;
  when: string;
  unit?: string;
  /** Color of the medication class, if it is about one. */
  color?: string;
  measure: Measure<T>;
  format: (v: T) => string;
  className?: string;
  /** What is known despite the NA, shown beside it. */
  known?: string;
  /** Breakdown of the value. A value without one has no tooltip; an NA always has its reasons. */
  children?: React.ReactNode;
}) {
  const isNa = measure.value === null;
  if (measure.value !== null && !children)
    return <span className={cn("font-medium tabular-nums", className)}>{format(measure.value)}</span>;
  return (
    <BreakdownTooltip
      title={title}
      when={when}
      unit={unit}
      color={color}
      reasons={isNa ? measure.reasons : []}
      className={className}
      trigger={
        measure.value !== null ? (
          <span className={cn("font-medium tabular-nums decoration-muted-foreground/60", UNDERLINE)}>
            {format(measure.value)}
          </span>
        ) : (
          <>
            <span className={cn("font-medium text-amber-700 dark:text-amber-400", UNDERLINE)}>NA</span>
            {known !== undefined && (
              <span className="text-[10px] whitespace-nowrap text-muted-foreground tabular-nums @xs:text-[11px] @md:text-xs">
                {known}
              </span>
            )}
          </>
        )
      }
    >
      {children}
    </BreakdownTooltip>
  );
}

function ClassCard({
  label,
  unit,
  tableNote,
  color,
  e,
  uses,
  on,
  over,
  ranged,
  inPipeline,
  children,
}: {
  /** Of the medication class. */
  label: string;
  unit: string;
  /** Equivalence table in use, if there is a choice. */
  tableNote?: string;
  color: string;
  e: ClassExposure;
  uses: Use[];
  /** The selected date, as text. */
  on: string;
  /** The period of the cumulative measures, as text. */
  over: string;
  /** It has a start. */
  ranged: boolean;
  /** medication_derived has these measures too. */
  inPipeline: boolean;
  children?: React.ReactNode;
}) {
  const d = e.documented;
  const { cumulative, onDay } = e.contributions;
  const doses = [
    {
      label: "Cumulative prescribed",
      measure: e.cumulativePrescribed,
      known: d.prescribed,
      kind: "prescribed",
      from: cumulative,
    },
    { label: "Cumulative taken", measure: e.cumulativeTaken, known: d.taken, kind: "taken", from: cumulative },
    { label: "Prescribed that day", measure: e.prescribedOnDay, known: d.prescribedOnDay, kind: "prescribed", from: onDay },
    { label: "Taken that day", measure: e.takenOnDay, known: d.takenOnDay, kind: "taken", from: onDay },
  ] as const;
  const reasons = [...doses.map((s) => s.measure), e.days, e.history].flatMap((x): Reason[] => x.reasons);
  const texts = reasonTexts(reasons);
  // The reasons of an NA already name these records.
  const blocking = new Set(e.history.reasons.map((r) => r.med));
  const listed = uses.filter((u) => !blocking.has(u.med));

  /** The known part of an NA goes below it in a narrow card. The rows are tall enough for both: the page must not jump. */
  const cell = "flex-col items-end gap-0.5 align-middle leading-none @md:flex-row @md:items-baseline @md:gap-1.5";
  const dose = (s: (typeof doses)[number]) => {
    const fmt = s.from === cumulative ? fmtTotal : fmtDayDose;
    return (
      <Value
        title={s.label}
        when={s.from === cumulative ? over : on}
        unit={tableNote ? `${unit}, ${tableNote}` : unit}
        color={color}
        measure={s.measure}
        format={fmt}
        className={cell}
        known={s.known === null ? "none known" : `${fmt(s.known)} known`}
      >
        {s.from.length > 0 &&
          (s.from === cumulative ? (
            <DoseBreakdown contributions={cumulative} kind={s.kind} measure={s.measure} known={s.known} />
          ) : (
            <DayDoseBreakdown contributions={onDay} kind={s.kind} measure={s.measure} known={s.known} />
          ))}
      </Value>
    );
  };
  const [cumulativePrescribed, cumulativeTaken, prescribedOnDay, takenOnDay] = doses;

  return (
    <div className="@container px-3 py-2">
      {/* In a wide card, a wider table would pull the values apart. */}
      <div className="max-w-lg">
        <div className="flex h-6 items-center gap-x-2 whitespace-nowrap">
          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />
          <h3 className="font-medium">
            {label}
            <span className="hidden @xs:inline"> exposure</span>
          </h3>
          <div className="ml-auto flex items-baseline gap-x-1.5">
            <span className="hidden text-[11px] text-muted-foreground @xs:inline">History</span>
            <Value
              title="History"
              when={on}
              color={color}
              measure={e.history}
              format={(v) => v}
              known={d.used ? "prior use known" : "none known"}
            >
              {listed.length > 0 && <UseList uses={listed} />}
            </Value>
          </div>
        </div>
        {/* As tall as the choice of table, which only one card has. */}
        <div className="flex h-7 items-center justify-between gap-x-2 text-xs whitespace-nowrap text-muted-foreground">
          <span>
            {unit}
            {!inPipeline && (
              <span title="Computed in the web UI only: medication_derived has no doses for this class."> · web UI only</span>
            )}
          </span>
          {children}
        </div>
        <table className="mt-1 w-full table-fixed text-right">
          <thead className="text-[11px] text-muted-foreground">
            <tr className="*:pb-0.5 *:font-normal">
              <td className="w-16 @xs:w-18" />
              <th scope="col">Prescribed</th>
              <th scope="col">Taken</th>
              <th scope="col" className="w-17 @xs:w-auto" title="Days with this class in the range">
                Days taken
              </th>
            </tr>
          </thead>
          <tbody className="text-base leading-none *:h-8 *:border-t *:border-border/60 @md:*:h-7">
            <tr>
              <RowLabel>Cumulative</RowLabel>
              <td>{dose(cumulativePrescribed)}</td>
              <td>{dose(cumulativeTaken)}</td>
              <td>
                <Value
                  title="Days taken"
                  when={over}
                  color={color}
                  measure={e.days}
                  format={fmtTotal}
                  className={cell}
                  known={d.days ? `${fmtTotal(d.days)} known` : "none known"}
                >
                  {cumulative.length > 0 && <DaysBreakdown contributions={cumulative} measure={e.days} known={d.days} />}
                </Value>
              </td>
            </tr>
            <tr>
              <RowLabel>That day</RowLabel>
              <td>{dose(prescribedOnDay)}</td>
              <td>{dose(takenOnDay)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      {/* Fixed height: the page must not jump while the slider is dragged. */}
      <div className="mt-1 flex h-4 gap-x-3 text-[11px] leading-4 text-muted-foreground">
        {texts.length > 0 && (
          <div className="truncate" title={texts.join("\n")}>
            <span className="font-medium text-amber-700 dark:text-amber-400">NA</span> {texts[0]}
            {texts.length > 1 && ` (+${texts.length - 1} more)`}
          </div>
        )}
        {ranged && (
          <div
            className="ml-auto shrink-0"
            title={`Cumulative doses and days taken: ${over}.${inPipeline ? " The measures in medication_derived count from the first record on." : ""}`}
          >
            Totals within the range{inPipeline && ", not as in medication_derived"}
          </div>
        )}
      </div>
    </div>
  );
}

const RowLabel = ({ children }: { children: React.ReactNode }) => (
  <th scope="row" className="text-left text-xs font-normal text-muted-foreground">
    {children}
  </th>
);
