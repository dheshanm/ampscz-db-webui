"use client";

import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, History } from "lucide-react";
import { type CSSProperties, useMemo, useState } from "react";
import Link from "@/components/nav/app-link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { eventShortLabel } from "@/lib/events";
import { fmtNum, humanize } from "@/lib/format";
import { type AgeReference, type DoseTable, exposureCurve, isInconclusive, measuresAt, prepareMeds } from "@/lib/medication-exposure";
import {
  affectsDoseMeasures,
  clampDate,
  type ClassFamily,
  classFamily,
  type CleanDate,
  effectiveDailyDose,
  FAMILY_ORDER,
  type FieldState,
  fieldStates,
  formatStudyDay,
  type Gap,
  type Highlight,
  isIntermittent,
  type LastUpdates,
  matchesHighlight,
  medKey,
  type MedSortKey,
  medStatus,
  type SortDir,
  sortMedRows,
  positionPct,
  studyDay,
  type SubjectMedications,
  type TimelineRow,
  timeTicks,
  timeWindow,
  type Window,
} from "@/lib/medications";
import type { VisitDate } from "@/lib/queries/medications";
import { cn } from "@/lib/utils";
import { DateSlider } from "./date-slider";
import { ExposureCurve } from "./exposure-curve";
import { ExposurePanel, type Jump } from "./exposure-panel";
import { barFill, countGaps, FieldCell, type Fill, FILLS, GapSummary, isUnknownMed, MissingChip, TOOLTIP_WARN } from "./gaps";
import { LastUpdated, NO_DATA_SHADE } from "./last-updated";

const LABEL_W = "24rem";
/** Name, dose and compliance inside the label column. */
const LABEL_COLS = "minmax(0,1fr) 4.25rem 3rem";
/** Width (in % of the track) of the fade used for an unknown start or end. */
const FADE_PCT = 4;
/** Room for the consent chip on the axis, in percent of the track. */
const CONSENT_CHIP_PCT = 10;
/** Text at the left edge of a track: above the guide lines, as the consent line would cross it. */
const EDGE_LABEL = "z-1 bg-background pr-1 text-[10px] whitespace-nowrap text-muted-foreground";

/** Code first: the names of the special codes are long and get truncated. */
const rowName = (r: TimelineRow) => (isUnknownMed(r) ? `${r.med.medId}: ${r.med.medName}` : r.med.medName);

interface Props {
  data: SubjectMedications;
  updates: LastUpdates;
  today: string;
  consent: string | null;
  visits: VisitDate[];
  age: AgeReference | null;
  /** med_use code -> dictionary label. */
  useLabels: Record<string, string>;
  /** medKey -> the entry's variable in its source form. */
  hrefs: Record<string, string>;
}

export function MedicationTimeline({ data, updates, today, consent, visits, age, useLabels, hrefs }: Props) {
  const updated = updates.current;
  const [full, setFull] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [table, setTable] = useState<DoseTable>("standard");
  const [gap, setGap] = useState<Gap | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const placed = data.rows.filter((r) => r.kind !== "undated");
  const undated = data.rows.filter((r) => r.kind === "undated");
  const w = useMemo(
    () =>
      timeWindow(
        data.rows,
        consent,
        [...visits.map((v) => v.date), ...(updated ? [updated] : [])],
        full,
      ),
    [data.rows, consent, visits, updated, full],
  );
  const ticks = useMemo(() => timeTicks(w), [w]);
  const families = FAMILY_ORDER.filter((f) => data.rows.some((r) => r.family.key === f.key));
  const ongoing = placed.filter((r) => r.ongoing).length;
  const gapCounts = countGaps(data.rows);
  const toCheck = data.rows.filter((r) => isUnknownMed(r) || r.flags.length > 0).length;
  // Each is ignored for a subject without that gap or class, or every entry would be dimmed.
  const selectedFamily = families.find((f) => f.key === family) ?? null;
  const highlight: Highlight = { gap: gap && gapCounts[gap].n > 0 ? gap : null, family: selectedFamily?.key ?? null };
  const isDimmed = (r: TimelineRow) => !matchesHighlight(r, highlight);

  // Derived measures on the selected date (consent, study day 1, until one is picked).
  // Clamped on read, so a date outside the study window comes back with "Full history".
  const date = clampDate(picked ?? consent ?? w.end, w);
  const prepared = useMemo(() => prepareMeds(data.rows.map((r) => r.med)), [data.rows]);
  // Undated past medications count from consent on: before it, they may not have started yet.
  const exposureOpts = useMemo(() => ({ undatedFrom: consent }), [consent]);
  const measures = measuresAt(prepared, date, age, exposureOpts);
  const curves = useMemo(
    () => ({
      ap: exposureCurve(prepared, "ap", w, table, exposureOpts),
      bzd: exposureCurve(prepared, "bzd", w, table, exposureOpts),
    }),
    [prepared, w, table, exposureOpts],
  );

  if (data.rows.length === 0 && data.noMeds.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No medication data for this subject in <code>forms_derived.medication_data</code>.
      </div>
    );
  }

  const inWindow = (d: string) => d >= w.start && d <= w.end;
  const shownVisits = visits.filter((v) => inWindow(v.date));
  const jumps: Jump[] = [
    ...(consent && inWindow(consent) ? [{ key: "consent", label: "Consent", date: consent }] : []),
    ...shownVisits.map((v) => ({ key: v.event, label: eventShortLabel(v.event), date: v.date })),
  ];
  const strips = [
    { key: "ap", title: "Antipsychotic", unit: `haloperidol-eq. mg (${table === "leucht" ? "Leucht" : "standard"})`, exposure: measures.ap[table] },
    { key: "bzd", title: "Benzodiazepine", unit: "diazepam-eq. mg", exposure: measures.bzd },
  ] as const;
  const shownStrips = strips.filter((s) => prepared.byClass[s.key].length > 0);
  const groups = (["current", "past"] as const)
    .map((g) => ({
      key: g,
      label: g === "current" ? "Current (during study)" : "Past (before screening)",
      rows: placed.filter((r) => r.group === g),
    }))
    .filter((g) => g.rows.length > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        <label className="flex cursor-pointer items-center gap-2">
          <Switch checked={full} onCheckedChange={setFull} />
          Full history
        </label>
        <span className="text-xs text-muted-foreground">
          {placed.length} on timeline · {ongoing} ongoing
          {undated.length > 0 && ` · ${undated.length} undated`}
          {consent ? ` · consent ${consent} (day 1)` : " · no consent date"}
        </span>
        <LastUpdated updates={updates} consent={consent} visits={visits.map((v) => v.date)} today={today} />
        {data.rows.length > 0 && <GapSummary counts={gapCounts} toCheck={toCheck} selected={highlight.gap} onSelect={setGap} />}
      </div>

      {data.rows.length > 0 && (
        <ExposurePanel
          date={date}
          w={w}
          consent={consent}
          jumps={jumps}
          measures={measures}
          table={table}
          onDate={setPicked}
          onTable={setTable}
        />
      )}

      {families.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          <ClassLegend families={families} selected={highlight.family} onSelect={setFamily} />
          {selectedFamily && highlight.gap && data.rows.every(isDimmed) && (
            <span role="status" className="font-medium">
              No {selectedFamily.label.toLowerCase()} entries with missing {highlight.gap}
            </span>
          )}
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <ChevronRight className="size-3" /> ongoing (as of last form update)
          </span>
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-5 rounded-sm" style={{ background: "linear-gradient(to right, transparent, var(--viz-other))" }} />
            unknown start / end
          </span>
          {updated && placed.length > 0 && (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className={cn("h-2.5 w-5 border-l border-foreground/60", NO_DATA_SHADE)} />
              after the last update: nothing recorded yet
            </span>
          )}
          <GapLegend rows={data.rows} />
        </div>
      )}

      {placed.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border" style={{ "--label-w": LABEL_W } as CSSProperties}>
          <div className="min-w-[900px]">
            <Axis w={w} ticks={ticks} consent={consent} visits={shownVisits} updated={updated}>
              <DateSlider date={date} w={w} consent={consent} onChange={setPicked} />
            </Axis>
            {groups.map((g) => (
              <section key={g.key}>
                <div className="border-t bg-muted/50 px-3 py-1 text-xs font-medium">
                  {g.label}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({g.rows.length}){g.key === "past" && updates.past && ` · last updated ${updates.past}`}
                  </span>
                </div>
                {g.rows.map((r) => (
                  <Row key={r.key} row={r} w={w} consent={consent} useLabels={useLabels} href={hrefs[r.key]} dimmed={isDimmed(r)} />
                ))}
              </section>
            ))}
            {shownStrips.length > 0 && (
              <section>
                <div className="border-t bg-muted/50 px-3 py-1 text-xs font-medium">Cumulative exposure</div>
                {shownStrips.map((s) => {
                  const { key, color } = classFamily(s.title);
                  return (
                    <div key={s.key} className={cn("transition-opacity", highlight.family && highlight.family !== key && "opacity-30")}>
                      <ExposureCurve
                        title={s.title}
                        unit={s.unit}
                        color={color}
                        points={curves[s.key]}
                        marker={{ date, value: s.exposure.cumulativePrescribed.value }}
                        w={w}
                        onDate={setPicked}
                      />
                    </div>
                  );
                })}
              </section>
            )}
            {/* Guide lines over the bar tracks (same box: the tracks have mx-2) */}
            <div
              className="pointer-events-none absolute top-0 right-2 bottom-0"
              style={{ left: "calc(var(--label-w) + 0.5rem)" }}
              aria-hidden
            >
              {updated && (
                <div
                  className={cn("absolute inset-y-0 right-0 border-l border-foreground/60", NO_DATA_SHADE)}
                  style={{ left: `${Math.max(0, positionPct(updated, w))}%` }}
                />
              )}
              {consent && inWindow(consent) && (
                <div className="absolute inset-y-0 border-l-2 border-foreground/60" style={{ left: `${positionPct(consent, w)}%` }} />
              )}
              {shownVisits.map((v) => (
                <div
                  key={v.event}
                  className="absolute inset-y-0 border-l border-dashed border-foreground/25"
                  style={{ left: `${positionPct(v.date, w)}%` }}
                />
              ))}
              <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-(--viz-8)" style={{ left: `${positionPct(date, w)}%` }} />
            </div>
          </div>
        </div>
      )}

      {undated.length > 0 && (
        <Section title={`Undated entries (${undated.length})`} note="No usable start or end date, so they can't be placed on the timeline.">
          <MedTable rows={undated} consent={consent} useLabels={useLabels} hrefs={hrefs} isDimmed={isDimmed} />
        </Section>
      )}

      {data.noMeds.length > 0 && (
        <Section title="Reported no medications">
          <ul className="list-disc pl-5 text-sm">
            {/* One per form, although a form can record it more than once. */}
            {data.noMeds
              .filter((m, i, all) => all.findIndex((o) => o.sourceForm === m.sourceForm) === i)
              .map((m) => (
                <li key={m.sourceForm}>
                  “No meds” recorded on{" "}
                  <Link href={hrefs[medKey(m)]} prefetch={false} className="font-mono text-xs break-all hover:underline">
                    {m.sourceForm}
                  </Link>
                </li>
              ))}
          </ul>
        </Section>
      )}

      {placed.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground">Table view</summary>
          <div className="mt-2">
            <MedTable rows={data.rows} consent={consent} useLabels={useLabels} hrefs={hrefs} isDimmed={isDimmed} />
          </div>
        </details>
      )}
    </div>
  );
}

/** Class colors. Selecting a class dims every entry of the others. */
function ClassLegend({
  families,
  selected,
  onSelect,
}: {
  families: ClassFamily[];
  selected: string | null;
  onSelect: (family: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Highlight a medication class">
      {families.map((f) => (
        <Button
          key={f.key}
          size="xs"
          variant={selected === f.key ? "default" : "outline"}
          aria-pressed={selected === f.key}
          title={selected === f.key ? "Clear the class highlight" : `Highlight the ${f.label.toLowerCase()} entries`}
          onClick={() => onSelect(selected === f.key ? null : f.key)}
        >
          <span className="size-2.5 rounded-sm" style={FILLS[f.key === "unknown" ? "hatched" : "solid"](f.color)} aria-hidden />
          {f.label}
        </Button>
      ))}
    </div>
  );
}

/** Explains the fills and "?" / "n/a" marks, but only the ones in use. */
function GapLegend({ rows }: { rows: TimelineRow[] }) {
  const fills = new Set(rows.filter((r) => r.kind !== "undated").map(barFill));
  const fields = rows.map((r) => ({ f: fieldStates(r.med), strong: affectsDoseMeasures(r.med) }));
  const missing = fields.filter(({ f }) => [f.dose, f.frequency, f.compliance].includes("missing"));
  const bars: [Fill, string][] = [
    ["pale", "compliance or frequency missing"],
    ["hollow", "dose missing"],
  ];
  const item = "flex items-center gap-1.5 text-muted-foreground";
  return (
    <>
      {bars
        .filter(([fill]) => fills.has(fill))
        .map(([fill, label]) => (
          <span key={fill} className={item}>
            <span className="h-2.5 w-5 rounded-sm" style={FILLS[fill]("var(--viz-other)")} />
            {label}
          </span>
        ))}
      {missing.some((m) => m.strong) && (
        <span className={item}>
          <MissingChip label="Value" strong /> missing, makes dose measures NA
        </span>
      )}
      {missing.some((m) => !m.strong) && (
        <span className={item}>
          <MissingChip label="Value" strong={false} /> missing
        </span>
      )}
      {fields.some(({ f }) => f.compliance === "notAsked") && <span className={item}>n/a: not asked for intermittent use</span>}
    </>
  );
}

/* ------------------------------------------------------------------ axis */

function Axis({
  w,
  ticks,
  consent,
  visits,
  updated,
  children,
}: {
  w: Window;
  ticks: ReturnType<typeof timeTicks>;
  consent: string | null;
  visits: VisitDate[];
  /** Last update of the current-medication forms. */
  updated: string | null;
  children: React.ReactNode;
}) {
  const consentPct = consent ? positionPct(consent, w) : -1;
  const consentVisible = consentPct >= 0 && consentPct <= 100;
  // The chip slides from left- to right-aligned with consent, so it never leaves the track.
  const chipLeft = consentPct - (CONSENT_CHIP_PCT * consentPct) / 100;
  // The window always reaches the last update, but may start after it.
  const updatedPct = updated ? Math.max(0, positionPct(updated, w)) : 0;
  return (
    <div className="sticky top-0 z-10 bg-background text-[11px]">
      <AxisRow label="Date">
        {ticks.map((t) => (
          <span key={t.date} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${positionPct(t.date, w)}%` }}>
            {t.label}
          </span>
        ))}
      </AxisRow>
      <AxisRow label="Study day" muted>
        {consent &&
          ticks
            // keep tick labels clear of the consent chip
            .filter((t) => {
              const pct = positionPct(t.date, w);
              return !consentVisible || pct < chipLeft - 2 || pct > chipLeft + CONSENT_CHIP_PCT;
            })
            .map((t) => (
              <span key={t.date} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${positionPct(t.date, w)}%` }}>
                {studyDay(t.date, consent)}
              </span>
            ))}
        {consent && consentVisible && (
          <span
            className="absolute -top-0.5 rounded bg-foreground px-1 font-medium whitespace-nowrap text-background"
            style={{ left: `${consentPct}%`, transform: `translateX(-${consentPct}%)` }}
            title={`Consent ${consent}`}
          >
            Consent · day 1
          </span>
        )}
        {!consent && <span className="text-muted-foreground">no consent date</span>}
      </AxisRow>
      <AxisRow label="Visits" muted tall>
        {visits.map((v, i) => (
          <span
            key={v.event}
            className={cn("absolute -translate-x-1/2 whitespace-nowrap", i % 2 ? "top-4" : "top-0")}
            style={{ left: `${positionPct(v.date, w)}%` }}
            title={`${v.event}: ${v.date}${consent ? ` (${formatStudyDay(studyDay(v.date, consent))})` : ""}`}
          >
            {eventShortLabel(v.event)}
          </span>
        ))}
      </AxisRow>
      {updated && (
        <AxisRow label="Last update" muted>
          <div className={cn("absolute -top-1 right-0 bottom-0 border-l border-foreground/60", NO_DATA_SHADE)} style={{ left: `${updatedPct}%` }} />
          <span
            className="absolute -top-0.5 flex items-center gap-1 rounded border border-foreground/60 bg-background px-1 font-medium whitespace-nowrap text-foreground tabular-nums"
            // Slides from left- to right-aligned with the date, so it never leaves the track.
            style={{ left: `${updatedPct}%`, transform: `translateX(-${updatedPct}%)` }}
            title={`Current medications last updated ${updated}${consent ? ` (${formatStudyDay(studyDay(updated, consent))})` : ""}. Nothing is recorded after this date.`}
          >
            <History className="size-3" aria-hidden />
            {updated}
          </span>
        </AxisRow>
      )}
      <div className="grid" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
        <div className="grid items-center gap-x-2 px-3 py-1.5 font-medium text-muted-foreground" style={{ gridTemplateColumns: LABEL_COLS }}>
          <span>As of (drag)</span>
          <span className="text-right">Dose</span>
          <span className="text-right" title="Compliance">
            Compl.
          </span>
        </div>
        <div className="relative mx-2 h-7">{children}</div>
      </div>
    </div>
  );
}

function AxisRow({ label, children, muted, tall }: { label: string; children: React.ReactNode; muted?: boolean; tall?: boolean }) {
  return (
    <div className="grid border-b" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
      <div className="px-3 py-1 font-medium text-muted-foreground">{label}</div>
      <div className={cn("relative mx-2", tall ? "h-9" : "h-6", muted && "text-muted-foreground")}>
        <div className="absolute inset-0 top-1">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ rows */

function medUseLabel(r: TimelineRow, useLabels: Record<string, string>): string | null {
  if (fieldStates(r.med).use === "missing") return null;
  return r.med.use === 1 ? "daily" : r.med.use === 2 ? "intermittent" : (useLabels[String(r.med.use)] ?? String(r.med.use));
}

function dateText(d: CleanDate, consent: string | null): string {
  if (d.date) return consent ? `${d.date} (${formatStudyDay(studyDay(d.date, consent))})` : d.date;
  if (d.reason) return `unknown: ${d.reason}, recorded as ${d.raw}`;
  return "unknown";
}

/** Dose and compliance as shown in the columns. Empty when not known. */
const doseText = (r: TimelineRow) => (r.med.dosage === null ? "" : `${fmtNum(r.med.dosage)} mg`);
const fmtAverage = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 3 });
const complianceText = (r: TimelineRow) => (r.med.compliance === null ? "" : `${fmtNum(r.med.compliance)}%`);

/** The dose; for intermittent use this is the dose per intake, so its frequency goes with it. */
function DoseCell({ row: r, inline }: { row: TimelineRow; inline?: boolean }) {
  const f = fieldStates(r.med);
  const strong = affectsDoseMeasures(r.med);
  const Tag = inline ? "span" : "div";
  return (
    <>
      <FieldCell label="Dose" value={doseText(r)} state={f.dose} strong={strong} />
      {isIntermittent(r.med) && (
        <Tag className={cn("whitespace-nowrap text-muted-foreground tabular-nums", inline ? "ml-1" : "text-[11px] leading-tight")}>
          × {f.frequency === "known" ? r.med.frequencyPerMonth : <MissingChip label="Frequency" strong={strong} />}/mo
        </Tag>
      )}
    </>
  );
}

interface Detail {
  label: string;
  value: string;
  state: FieldState;
}

/** What the entry does to the derived measures, if anything. */
function effectText(r: TimelineRow): string | null {
  if (isInconclusive(r.med)) return "Makes the cumulative totals NA from its start on";
  if (!affectsDoseMeasures(r.med)) return null;
  const f = fieldStates(r.med);
  if (f.dose === "missing") return "Without a dose, the prescribed and taken doses are NA";
  if (isIntermittent(r.med))
    return f.frequency === "missing" ? "Without a frequency, the prescribed and taken doses are NA" : null;
  if (f.compliance !== "known") return "Without compliance, the taken dose is NA";
  return null;
}

/** Every field is listed: one that is left out can't be told apart from one that is missing. */
function details(r: TimelineRow, consent: string | null, useLabels: Record<string, string>): Detail[] {
  const m = r.med;
  const f = fieldStates(m);
  const field = (label: string, state: FieldState, value: () => string): Detail => ({
    label,
    state,
    value: state === "known" ? value() : state === "missing" ? "missing" : "not asked (intermittent use)",
  });
  const plain = (label: string, value: string): Detail => ({ label, value, state: "known" });
  const date = (label: string, d: CleanDate): Detail => ({ label, value: dateText(d, consent), state: d.date ? "known" : "missing" });
  const indication = [m.indication, m.indicationComment && (m.indication ? `(${m.indicationComment})` : m.indicationComment)];

  const out = [
    plain("Class", m.medClass || "—"),
    field("Indication", m.indication || m.indicationComment ? "known" : "missing", () => indication.filter(Boolean).join(" ")),
    field(isIntermittent(m) ? "Dose per intake" : "Dose", f.dose, () => doseText(r)),
    field("Use", f.use, () => useLabels[String(m.use)] ?? String(m.use)),
  ];
  // Only asked for intermittent use, where its absence says something.
  if (f.frequency !== "notAsked") out.push(field("Frequency", f.frequency, () => `${m.frequencyPerMonth} / month`));
  const { mg } = effectiveDailyDose(m);
  if (isIntermittent(m) && mg !== null) out.push(plain("Average", `${fmtAverage(mg)} mg / day (used for the dose measures)`));
  out.push(
    field("Compliance", f.compliance, () => complianceText(r)),
    date("Start", r.start),
    date(r.ongoing ? "Ongoing as of" : "End", r.end),
  );
  if (m.durationDays !== null)
    out.push(
      plain("Duration", `${m.durationDays} days${m.durationSource && m.durationSource !== "dates" ? ` (from ${m.durationSource})` : ""}`),
    );
  const effect = effectText(r);
  if (effect) out.push(plain("Effect", effect));
  out.push(plain("Source", `${m.sourceForm} · med ${m.medIdx}`));
  return out;
}

/** Fields the dose measures are computed from. */
const MEASURE_FIELDS = new Set(["Dose", "Dose per intake", "Frequency", "Compliance", "Start", "End", "Ongoing as of"]);

function Row({
  row: r,
  w,
  consent,
  useLabels,
  href,
  dimmed,
}: {
  row: TimelineRow;
  w: Window;
  consent: string | null;
  useLabels: Record<string, string>;
  href: string;
  dimmed: boolean;
}) {
  const s = r.start.date;
  const e = r.end.date;
  // Raw positions (may fall outside 0–100 when clipped by the window).
  let left: number;
  let right: number;
  if (s && e) {
    left = positionPct(s < e ? s : e, w);
    right = positionPct(s < e ? e : s, w);
  } else if (s) {
    left = positionPct(s, w);
    // The measures treat a 777 / 888 record without an end as covering every later day: so does its bar.
    right = isInconclusive(r.med) ? Math.max(100, left + FADE_PCT) : left + FADE_PCT;
  } else {
    right = positionPct(e!, w);
    left = right - FADE_PCT;
  }
  const clippedLeft = left < 0;
  const clippedRight = right > 100;
  const outside = right < 0 || left > 100;
  const l = Math.max(0, left);
  const width = Math.max(0.6, Math.min(100, right) - l);
  const color = r.family.color;
  // The fade is a mask, so it works on solid and hatched bars alike.
  const maskImage = r.startUnknown
    ? "linear-gradient(to right, transparent, black 70%)"
    : r.endUnknown
      ? "linear-gradient(to right, black 30%, transparent)"
      : undefined;
  const fill = FILLS[barFill(r)](color);
  const states = fieldStates(r.med);
  const strong = affectsDoseMeasures(r.med);
  const info = details(r, consent, useLabels);
  const name = rowName(r);
  const ariaLabel = `${name}: ${info.map((d) => `${d.label} ${d.value}`).join("; ")}`;
  const sub = [
    isUnknownMed(r) ? "Unknown medication" : humanize(r.med.medClass.toLowerCase()),
    medUseLabel(r, useLabels) ?? "use missing",
  ].join(" · ");

  return (
    <div
      className={cn("grid border-t transition-opacity hover:bg-muted/40", dimmed && "opacity-30")}
      style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}
    >
      <div className="grid items-center gap-x-2 px-3 py-1" style={{ gridTemplateColumns: LABEL_COLS }}>
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="size-2 shrink-0 rounded-sm" style={FILLS[isUnknownMed(r) ? "hatched" : "solid"](color)} />
          <div className="min-w-0 leading-tight">
            <Link
              href={href}
              prefetch={false}
              className="block truncate rounded-sm text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              title={name}
            >
              {name}
            </Link>
            <div className="truncate text-[11px] text-muted-foreground">{sub}</div>
          </div>
          {r.flags.length > 0 && (
            <span title={r.flags.join("\n")} className="ml-auto shrink-0 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-3.5" />
            </span>
          )}
        </div>
        <div className="text-right text-xs">
          <DoseCell row={r} />
        </div>
        <div className="text-right text-xs">
          <FieldCell label="Compliance" value={complianceText(r)} state={states.compliance} strong={strong} />
        </div>
      </div>
      <div className="relative mx-2 h-10">
        {clippedLeft && !outside && s && (
          <span className={cn("absolute top-0 left-0", EDGE_LABEL)}>
            ← since {s}
          </span>
        )}
        {outside ? (
          <span className={cn("absolute top-3.5", EDGE_LABEL, left > 100 ? "right-0" : "left-0")}>
            {left > 100 ? `after window: ${s ?? e} →` : `← ${s ?? "?"} – ${e ?? "?"} (outside window)`}
          </span>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href={href}
                // Each entry has its own URL, and a form page is large.
                prefetch={false}
                aria-label={ariaLabel}
                className={cn(
                  "absolute top-3.5 flex h-3.5 items-center rounded-[4px] ring-offset-1 hover:ring-2 hover:ring-foreground/40",
                  clippedLeft && "rounded-l-none",
                  clippedRight && "rounded-r-none",
                  r.flags.length > 0 && "outline-2 outline-offset-1 outline-amber-500 outline-dashed",
                )}
                style={{ left: `${l}%`, width: `${width}%` }}
              >
                {/* The fill is a child: a mask on the link would also clip its ring and outline. */}
                <span
                  className="size-full rounded-[inherit]"
                  // No border where the window cuts the bar off: it doesn't end there.
                  style={{ ...fill, ...(clippedLeft && { borderLeft: 0 }), ...(clippedRight && { borderRight: 0 }), maskImage }}
                />
              </Link>
            </TooltipTrigger>
            <TooltipContent className="max-w-sm text-xs">
              {/* single block child: TooltipContent is inline-flex */}
              <div className="min-w-0">
                <div className="mb-1 font-medium">{name}</div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
                  {info.map((d) => (
                    <div key={d.label} className="contents">
                      <dt className="opacity-70">{d.label}</dt>
                      <dd
                        className={cn(
                          "break-words",
                          d.state === "missing" && (strong && MEASURE_FIELDS.has(d.label) ? TOOLTIP_WARN : "italic opacity-80"),
                          d.state === "notAsked" && "opacity-60",
                        )}
                      >
                        {d.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {r.flags.map((f) => (
                  <div key={f} className={cn("mt-1", TOOLTIP_WARN)}>
                    ⚠ {f}
                  </div>
                ))}
                <div className="mt-1 opacity-70">Click to go to this entry in the source form</div>
              </div>
            </TooltipContent>
          </Tooltip>
        )}
        {r.ongoing && !outside && e && !clippedRight && (
          <ChevronRight
            className="absolute top-[11px] size-5"
            style={{ left: `calc(${Math.min(100, right)}% - 6px)`, color }}
            aria-hidden
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ tables */

const MED_COLUMNS: { key: MedSortKey; label: string }[] = [
  { key: "name", label: "Medication" },
  { key: "class", label: "Class" },
  { key: "dose", label: "Dose / use" },
  { key: "compliance", label: "Compliance" },
  { key: "start", label: "Start" },
  { key: "end", label: "End" },
  { key: "duration", label: "Duration" },
  { key: "status", label: "Status" },
];

function SortHeader({
  column,
  sort,
  onToggle,
  last,
}: {
  column: { key: MedSortKey; label: string };
  sort: { key: MedSortKey; dir: SortDir } | null;
  onToggle: (key: MedSortKey) => void;
  last: boolean;
}) {
  const active = sort?.key === column.key ? sort.dir : null;
  const Icon = active === "asc" ? ArrowUp : active === "desc" ? ArrowDown : ArrowUpDown;
  const next = active === null ? "ascending" : active === "asc" ? "descending" : "default order";
  return (
    <th
      className={cn("py-1.5 font-medium", !last && "pr-3")}
      aria-sort={active === "asc" ? "ascending" : active === "desc" ? "descending" : "none"}
    >
      <button
        type="button"
        onClick={() => onToggle(column.key)}
        aria-label={`Sort by ${column.label}, ${next}`}
        className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}
      >
        {column.label}
        <Icon className={cn("size-3", !active && "opacity-40")} />
      </button>
    </th>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border">
      <div className="border-b bg-muted/50 px-3 py-2 text-sm font-medium">
        {title} {note && <span className="font-normal text-muted-foreground">: {note}</span>}
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

function MedTable({
  rows,
  consent,
  useLabels,
  hrefs,
  isDimmed,
}: {
  rows: TimelineRow[];
  consent: string | null;
  useLabels: Record<string, string>;
  hrefs: Record<string, string>;
  isDimmed: (r: TimelineRow) => boolean;
}) {
  // null = default (timeline) order. Each table instance sorts independently.
  const [sort, setSort] = useState<{ key: MedSortKey; dir: SortDir } | null>(null);
  const sorted = useMemo(() => (sort ? sortMedRows(rows, sort.key, sort.dir) : rows), [rows, sort]);
  // Click cycles: ascending → descending → default order.
  const toggle = (key: MedSortKey) =>
    setSort((cur) => (cur?.key !== key ? { key, dir: "asc" } : cur.dir === "asc" ? { key, dir: "desc" } : null));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-left text-muted-foreground">
          <tr className="border-b">
            {MED_COLUMNS.map((c, i) => (
              <SortHeader key={c.key} column={c} sort={sort} onToggle={toggle} last={i === MED_COLUMNS.length - 1} />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {sorted.map((r) => (
            <tr key={r.key} className={cn("transition-opacity", r.flags.length > 0 && "bg-amber-500/5", isDimmed(r) && "opacity-30")}>
              <td className="py-1 pr-3">
                {/* td ignores max-width in auto table layout: truncate an inner block */}
                <Link href={hrefs[r.key]} prefetch={false} className="block max-w-72 truncate hover:underline" title={rowName(r)}>
                  {rowName(r)}
                </Link>
              </td>
              <td className="py-1 pr-3">
                <span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: r.family.color }} />
                {r.med.medClass}
              </td>
              <td className="py-1 pr-3">
                <DoseCell row={r} inline />
                {` · ${medUseLabel(r, useLabels) ?? "use missing"}`}
              </td>
              <td className="py-1 pr-3">
                <FieldCell
                  label="Compliance"
                  value={complianceText(r)}
                  state={fieldStates(r.med).compliance}
                  strong={affectsDoseMeasures(r.med)}
                />
              </td>
              <td className="py-1 pr-3 tabular-nums">{dateText(r.start, consent)}</td>
              <td className="py-1 pr-3 tabular-nums">{dateText(r.end, consent)}</td>
              <td className="py-1 pr-3">
                {r.med.durationDays !== null ? `${r.med.durationDays} d` : "—"}
                {r.med.durationSource && r.med.durationSource !== "dates" && (
                  <span className="text-muted-foreground"> ({r.med.durationSource})</span>
                )}
              </td>
              <td className="py-1">
                {medStatus(r)}
                {r.flags.length > 0 && <span className="ml-1 text-amber-700 dark:text-amber-400"> ⚠ {r.flags.join("; ")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

