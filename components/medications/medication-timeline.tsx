"use client";

import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useMemo, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { eventShortLabel } from "@/lib/events";
import { humanize } from "@/lib/format";
import { type AgeReference, type DoseTable, exposureCurve, isInconclusive, measuresAt, prepareMeds } from "@/lib/medication-exposure";
import {
  clampDate,
  classFamily,
  type CleanDate,
  FAMILY_ORDER,
  formatStudyDay,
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

const LABEL_W = "17rem";
/** Width (in % of the track) of the fade used for an unknown start or end. */
const FADE_PCT = 4;

/** Special code (111 / 777 / 888): medication unknown or not coded. */
const isUnknownMed = (r: TimelineRow) => r.family.key === "unknown";
const hatch = (color: string) => `repeating-linear-gradient(135deg, ${color} 0 3px, color-mix(in srgb, ${color} 25%, transparent) 3px 6px)`;
/** Code first: the names of the special codes are long and get truncated. */
const rowName = (r: TimelineRow) => (isUnknownMed(r) ? `${r.med.medId}: ${r.med.medName}` : r.med.medName);

interface Props {
  data: SubjectMedications;
  consent: string | null;
  visits: VisitDate[];
  age: AgeReference | null;
  /** med_use code -> dictionary label. */
  useLabels: Record<string, string>;
  /** row key -> source form record. */
  hrefs: Record<string, string>;
}

export function MedicationTimeline({ data, consent, visits, age, useLabels, hrefs }: Props) {
  const [full, setFull] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [table, setTable] = useState<DoseTable>("standard");
  const placed = data.rows.filter((r) => r.kind !== "undated");
  const undated = data.rows.filter((r) => r.kind === "undated");
  const w = useMemo(
    () =>
      timeWindow(
        data.rows,
        consent,
        visits.map((v) => v.date),
        full,
      ),
    [data.rows, consent, visits, full],
  );
  const ticks = useMemo(() => timeTicks(w), [w]);
  const families = FAMILY_ORDER.filter((f) => data.rows.some((r) => r.family.key === f.key));
  const ongoing = placed.filter((r) => r.ongoing).length;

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
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {families.map((f) => (
            <span key={f.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: f.key === "unknown" ? hatch(f.color) : f.color }} />
              {f.label}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <ChevronRight className="size-3" /> ongoing (as of last form update)
          </span>
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-5 rounded-sm" style={{ background: "linear-gradient(to right, transparent, var(--viz-other))" }} />
            unknown start / end
          </span>
        </div>
      )}

      {placed.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border" style={{ "--label-w": LABEL_W } as CSSProperties}>
          <div className="min-w-[760px]">
            <Axis w={w} ticks={ticks} consent={consent} visits={shownVisits}>
              <DateSlider date={date} w={w} consent={consent} onChange={setPicked} />
            </Axis>
            {groups.map((g) => (
              <section key={g.key}>
                <div className="border-t bg-muted/50 px-3 py-1 text-xs font-medium">
                  {g.label} <span className="font-normal text-muted-foreground">({g.rows.length})</span>
                </div>
                {g.rows.map((r) => (
                  <Row key={r.key} row={r} w={w} consent={consent} useLabels={useLabels} href={hrefs[r.key]} />
                ))}
              </section>
            ))}
            {shownStrips.length > 0 && (
              <section>
                <div className="border-t bg-muted/50 px-3 py-1 text-xs font-medium">Cumulative exposure</div>
                {shownStrips.map((s) => (
                  <ExposureCurve
                    key={s.key}
                    title={s.title}
                    unit={s.unit}
                    color={classFamily(s.title).color}
                    points={curves[s.key]}
                    marker={{ date, value: s.exposure.cumulativePrescribed.value }}
                    w={w}
                    onDate={setPicked}
                  />
                ))}
              </section>
            )}
            {/* Guide lines over the bar tracks (same box: the tracks have mx-2) */}
            <div
              className="pointer-events-none absolute top-0 right-2 bottom-0"
              style={{ left: "calc(var(--label-w) + 0.5rem)" }}
              aria-hidden
            >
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
          <MedTable rows={undated} consent={consent} useLabels={useLabels} hrefs={hrefs} />
        </Section>
      )}

      {data.noMeds.length > 0 && (
        <Section title="Reported no medications">
          <ul className="list-disc pl-5 text-sm">
            {[...new Set(data.noMeds.map((m) => m.sourceForm))].map((f) => (
              <li key={f}>
                “No meds” recorded on <code className="text-xs">{f}</code>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {placed.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground">Table view</summary>
          <div className="mt-2">
            <MedTable rows={data.rows} consent={consent} useLabels={useLabels} hrefs={hrefs} />
          </div>
        </details>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ axis */

function Axis({
  w,
  ticks,
  consent,
  visits,
  children,
}: {
  w: Window;
  ticks: ReturnType<typeof timeTicks>;
  consent: string | null;
  visits: VisitDate[];
  children: React.ReactNode;
}) {
  const consentPct = consent ? positionPct(consent, w) : -1;
  const consentVisible = consentPct >= 0 && consentPct <= 100;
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
            .filter((t) => !consentVisible || Math.abs(positionPct(t.date, w) - consentPct) > 6)
            .map((t) => (
              <span key={t.date} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${positionPct(t.date, w)}%` }}>
                {studyDay(t.date, consent)}
              </span>
            ))}
        {consent && consentVisible && (
          <span
            className="absolute -top-0.5 -translate-x-1/2 rounded bg-foreground px-1 font-medium whitespace-nowrap text-background"
            style={{ left: `${consentPct}%` }}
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
      <div className="grid" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
        <div className="px-3 py-1.5 font-medium text-muted-foreground">As of (drag)</div>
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

const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ""));

function medUseLabel(r: TimelineRow, useLabels: Record<string, string>): string | null {
  if (r.med.use === null) return null;
  return r.med.use === 1 ? "daily" : r.med.use === 2 ? "intermittent" : (useLabels[String(r.med.use)] ?? String(r.med.use));
}

function dateText(d: CleanDate, consent: string | null): string {
  if (d.date) return consent ? `${d.date} (${formatStudyDay(studyDay(d.date, consent))})` : d.date;
  if (d.reason) return `unknown: ${d.reason}, recorded as ${d.raw}`;
  return "unknown";
}

function details(r: TimelineRow, consent: string | null, useLabels: Record<string, string>): [string, string][] {
  const m = r.med;
  const out: [string, string][] = [["Class", m.medClass || "—"]];
  if (m.indication) out.push(["Indication", m.indication + (m.indicationComment ? ` (${m.indicationComment})` : "")]);
  else if (m.indicationComment) out.push(["Indication", m.indicationComment]);
  if (m.dosage !== null) out.push(["Dose", `${fmtNum(m.dosage)} mg`]);
  if (m.use !== null) out.push(["Use", useLabels[String(m.use)] ?? String(m.use)]);
  if (m.frequencyPerMonth !== null) out.push(["Frequency", `${m.frequencyPerMonth} / month`]);
  if (m.compliance !== null) out.push(["Compliance", `${m.compliance}%`]);
  out.push(["Start", dateText(r.start, consent)]);
  out.push([r.ongoing ? "Ongoing as of" : "End", dateText(r.end, consent)]);
  if (m.durationDays !== null)
    out.push([
      "Duration",
      `${m.durationDays} days${m.durationSource && m.durationSource !== "dates" ? ` (from ${m.durationSource})` : ""}`,
    ]);
  if (isInconclusive(m)) out.push(["Effect", "Makes the cumulative totals NA from its start on"]);
  out.push(["Source", `${m.sourceForm} · med ${m.medIdx}`]);
  return out;
}

function Row({
  row: r,
  w,
  consent,
  useLabels,
  href,
}: {
  row: TimelineRow;
  w: Window;
  consent: string | null;
  useLabels: Record<string, string>;
  href?: string;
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
  const background = isUnknownMed(r) ? hatch(color) : color;
  const info = details(r, consent, useLabels);
  const name = rowName(r);
  const ariaLabel = `${name}: ${info.map(([k, v]) => `${k} ${v}`).join("; ")}`;
  const sub = [isUnknownMed(r) ? "Unknown medication" : humanize(r.med.medClass.toLowerCase()), r.med.dosage !== null ? `${fmtNum(r.med.dosage)} mg` : null, medUseLabel(r, useLabels)]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid border-t hover:bg-muted/40" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
      <div className="flex min-w-0 items-center gap-1.5 px-3 py-1">
        <span className="size-2 shrink-0 rounded-sm" style={{ background }} />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm" title={name}>
            {name}
          </div>
          <div className="truncate text-[11px] text-muted-foreground">{sub}</div>
        </div>
        {r.flags.length > 0 && (
          <span title={r.flags.join("\n")} className="ml-auto shrink-0 text-amber-600">
            <AlertTriangle className="size-3.5" />
          </span>
        )}
      </div>
      <div className="relative mx-2 h-10">
        {clippedLeft && !outside && s && (
          <span className="absolute top-0 left-0 text-[10px] whitespace-nowrap text-muted-foreground">
            ← since {s}
          </span>
        )}
        {outside ? (
          <span className={cn("absolute top-3.5 text-[10px] whitespace-nowrap text-muted-foreground", left > 100 ? "right-0" : "left-0")}>
            {left > 100 ? `after window: ${s ?? e} →` : `← ${s ?? "?"} – ${e ?? "?"} (outside window)`}
          </span>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href={href ?? "#"}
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
                <span className="size-full rounded-[inherit]" style={{ background, maskImage }} />
              </Link>
            </TooltipTrigger>
            <TooltipContent className="max-w-sm text-xs">
              {/* single block child: TooltipContent is inline-flex */}
              <div className="min-w-0">
              <div className="mb-1 font-medium">{name}</div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
                {info.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="opacity-70">{k}</dt>
                    <dd className="break-words">{v}</dd>
                  </div>
                ))}
              </dl>
              {r.flags.map((f) => (
                <div key={f} className="mt-1 font-medium text-amber-300">
                  ⚠ {f}
                </div>
              ))}
              <div className="mt-1 opacity-70">Click to open the source form</div>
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
}: {
  rows: TimelineRow[];
  consent: string | null;
  useLabels: Record<string, string>;
  hrefs: Record<string, string>;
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
            <tr key={r.key} className={cn(r.flags.length > 0 && "bg-amber-500/5")}>
              <td className="py-1 pr-3">
                {/* td ignores max-width in auto table layout: truncate an inner block */}
                <a href={hrefs[r.key]} className="block max-w-72 truncate hover:underline" title={rowName(r)}>
                  {rowName(r)}
                </a>
              </td>
              <td className="py-1 pr-3">
                <span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: r.family.color }} />
                {r.med.medClass}
              </td>
              <td className="py-1 pr-3">{[r.med.dosage !== null ? `${fmtNum(r.med.dosage)} mg` : null, medUseLabel(r, useLabels)].filter(Boolean).join(" · ") || "—"}</td>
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
                {r.flags.length > 0 && <span className="ml-1 text-amber-700"> ⚠ {r.flags.join("; ")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

