"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  CLASS_KEYS,
  CLASS_PREFIXES,
  type ClassExposure,
  type DoseTable,
  type ExposureMeasures,
  type Measure,
  type Reason,
  reasonTexts,
} from "@/lib/medication-exposure";
import { classFamily, formatStudyDay, studyDay, type Window } from "@/lib/medications";
import { cn } from "@/lib/utils";

export interface Jump {
  key: string;
  label: string;
  date: string;
}

const CLASS_LABELS = { ap: "Antipsychotic", ad: "Antidepressant", bzd: "Benzodiazepine", ms: "Mood stabilizer", stim: "Stimulant" };

const KNOWN_NOTE =
  "Known: only days with a known state, dose and (for taken) compliance. Not the derived measure, which is NA.";

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function ExposurePanel({
  date,
  w,
  consent,
  jumps,
  measures: m,
  table,
  onDate,
  onTable,
}: {
  date: string;
  w: Window;
  consent: string | null;
  jumps: Jump[];
  measures: ExposureMeasures;
  table: DoseTable;
  onDate: (date: string) => void;
  onTable: (table: DoseTable) => void;
}) {
  return (
    <section className="rounded-lg border text-sm" aria-label="Derived measures on the selected date">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/50 px-3 py-2">
        <label className="flex items-center gap-2 font-medium">
          As of
          <DateInput date={date} w={w} onDate={onDate} />
        </label>
        {consent && <span className="min-w-20 text-muted-foreground tabular-nums">{formatStudyDay(studyDay(date, consent))}</span>}
        <div className="flex flex-wrap gap-1">
          {jumps.map((j) => (
            <Button
              key={j.key}
              size="xs"
              variant={j.date === date ? "secondary" : "outline"}
              title={`${j.key}: ${j.date}`}
              onClick={() => onDate(j.date)}
            >
              {j.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <ClassCard title="Antipsychotic exposure" unit="haloperidol-equivalent mg" color={classFamily("ANTIPSYCHOTIC").color} e={m.ap[table]}>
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
        </ClassCard>
        <ClassCard title="Benzodiazepine exposure" unit="diazepam-equivalent mg" color={classFamily("BENZODIAZEPINE").color} e={m.bzd} />
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t px-3 py-2 text-xs">
        <span className="font-medium">Taking on this date</span>
        {CLASS_KEYS.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm" style={{ background: classFamily(CLASS_PREFIXES[k]).color }} />
            <span className="text-muted-foreground">{CLASS_LABELS[k]}</span>
            <Value measure={m.current[k]} format={(v) => (v ? "yes" : "no")} className="min-w-5" />
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Any psychotropic so far</span>
          <Value measure={m.everPsychotropic} format={(v) => (v ? "yes" : "no")} className="min-w-5" />
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Age at first</span>
          {m.everPsychotropic.value === 0 ? (
            <span className="min-w-10" title="Never prescribed">—</span>
          ) : (
            <Value measure={m.ageFirstPsychotropic} format={(v) => `${v.toFixed(1)} y`} className="min-w-10" />
          )}
        </span>
      </div>
    </section>
  );
}

/** Commits as soon as a date inside the window is entered; anything else is dropped on blur. */
function DateInput({ date, w, onDate }: { date: string; w: Window; onDate: (date: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      type="date"
      className="h-7 w-36 bg-background tabular-nums"
      value={draft ?? date}
      min={w.start}
      max={w.end}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        if (v >= w.start && v <= w.end) onDate(v);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function Value<T>({
  measure,
  format,
  className,
  known,
}: {
  measure: Measure<T>;
  format: (v: T) => string;
  className?: string;
  /** What is known despite the NA, shown beside it. */
  known?: string;
}) {
  if (measure.value !== null) return <span className={cn("font-medium tabular-nums", className)}>{format(measure.value)}</span>;
  const na = (
    <span
      className={cn("cursor-help font-medium text-amber-700 underline decoration-dotted underline-offset-2 dark:text-amber-400", className)}
      title={`Not available:\n${reasonTexts(measure.reasons).join("\n")}`}
    >
      NA
    </span>
  );
  if (known === undefined) return na;
  return (
    <span className="inline-flex items-baseline gap-x-1.5">
      {na}
      <span className="cursor-help text-xs whitespace-nowrap text-muted-foreground tabular-nums" title={KNOWN_NOTE}>
        {known}
      </span>
    </span>
  );
}

function ClassCard({
  title,
  unit,
  color,
  e,
  children,
}: {
  title: string;
  unit: string;
  color: string;
  e: ClassExposure;
  children?: React.ReactNode;
}) {
  const d = e.documented;
  const stats: { label: string; measure: Measure; known: number | null }[] = [
    { label: "Cumulative prescribed", measure: e.cumulativePrescribed, known: d.prescribed },
    { label: "Cumulative taken", measure: e.cumulativeTaken, known: d.taken },
    { label: "Days taken", measure: e.days, known: d.days || null },
    { label: "Prescribed that day", measure: e.prescribedOnDay, known: d.prescribedOnDay },
    { label: "Taken that day", measure: e.takenOnDay, known: d.takenOnDay },
  ];
  const reasons: Reason[] = [...stats.map((s) => s.measure), e.history].flatMap((x) => x.reasons);
  const texts = reasonTexts(reasons);

  return (
    <div className="@container px-3 py-2">
      <div className="flex min-h-7 flex-wrap items-center gap-x-2">
        <span className="size-2.5 rounded-sm" style={{ background: color }} />
        <h3 className="font-medium">{title}</h3>
        <span className="text-xs text-muted-foreground">{unit}</span>
        <div className="ml-auto">{children}</div>
      </div>
      {/* 2 columns in a narrow card, so a known value never wraps (and changes the height). */}
      <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5 @md:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-[11px] text-muted-foreground">{s.label}</dt>
            <dd className="text-base leading-tight">
              <Value measure={s.measure} format={fmt} known={s.known === null ? "none known" : `${fmt(s.known)} known`} />
            </dd>
          </div>
        ))}
        <div>
          <dt className="text-[11px] text-muted-foreground">History</dt>
          <dd className="text-base leading-tight">
            <Value measure={e.history} format={(v) => v} known={d.used ? "prior use known" : "none known"} />
          </dd>
        </div>
      </dl>
      {/* Fixed height: the page must not jump while the slider is dragged. */}
      <div className="mt-2 h-4 text-[11px] leading-4 text-muted-foreground">
        {texts.length > 0 && (
          <div className="truncate" title={texts.join("\n")}>
            <span className="font-medium text-amber-700 dark:text-amber-400">NA</span> {texts[0]}
            {texts.length > 1 && ` (+${texts.length - 1} more)`}
          </div>
        )}
      </div>
    </div>
  );
}
