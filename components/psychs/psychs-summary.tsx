"use client";

import { Table2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { ChangeMark } from "@/components/charts/change-mark";
import { RatingBar } from "@/components/charts/rating-bar";
import { axisMax } from "@/components/charts/score-trend";
import { SparkTrend } from "@/components/charts/spark-trend";
import { useGridKeys } from "@/components/charts/use-grid-keys";
import { FieldLink } from "@/components/form-view/field-link";
import { FormSummary, SummaryPart } from "@/components/form-view/form-summary";
import { Hint } from "@/components/hint";
import Link from "@/components/nav/app-link";
import { PressButton } from "@/components/press-button";
import { fieldHref } from "@/components/subject/visit-table";
import { TooltipCard } from "@/components/tooltip-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel, eventShortLabel } from "@/lib/events";
import {
  ATTENUATED,
  CRITERIA,
  type CriterionInfo,
  formOfCriteria,
  formOfSymptom,
  psychsVar,
  SCORE_KEYS,
  type ScoreKey,
  SCORES,
  type Status,
  STATUS_DETAILS,
  STATUS_LABELS,
  STATUS_TEXTS,
  type Symptom,
  symptomCode,
  symptomCodes,
  SYMPTOM_GROUPS,
  SYMPTOM_GROUP_TEXTS,
  type SymptomGroup,
  symptomName,
  SYMPTOMS,
  TERMS,
} from "@/lib/psychs/catalog";
import { partsOf, type PsychsResult, type VisitCriterion } from "@/lib/psychs/evaluate";
import { type CourseVisit, type EarlierVisit, longerPeak, type PsychsVisitSummary } from "@/lib/psychs/visit";
import { cn } from "@/lib/utils";
import { CriterionCard, CriterionMark, criterionText } from "./criterion";
import { BarsLegend, PsychsLegend, SparkLegend } from "./legend";
import { StatusMark } from "./marks";
import { RatingCard, severityText } from "./rating-card";
import { noTotalText, PSYCHOSIS_SHORT, PSYCHOSIS_TEXTS } from "./texts";
import { useCompareFirst } from "./use-compare-first";

const LINK = "rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

/** Side by side they are equally long, and each is one of the two forms. */
const COLUMNS: SymptomGroup[][] = [["ideas"], ["perception", "communication"]];

interface Place {
  /** The form of the page. */
  form: string;
  /** The other form of the interview, at the same visit. */
  otherHref: string;
}

/** To a variable: further down on this page, or in the other form. */
function VariableLink({
  place,
  inForm,
  field,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { place: Place; inForm: string; field: string }) {
  return inForm === place.form ? (
    <FieldLink {...props} field={field} />
  ) : (
    <Link {...props} href={fieldHref({ href: place.otherHref }, field)} prefetch={false} />
  );
}

/** The whole interview at a glance, above each of its two forms. */
export function PsychsSummary({
  event,
  summary: { result: r, earlier, course },
  courseHrefs,
  acrossHref,
  ...place
}: Place & {
  event: string;
  summary: PsychsVisitSummary;
  /** The form at each visit of `course`. */
  courseHrefs: (string | null)[];
  acrossHref: string;
}) {
  const [compareFirst, setCompareFirst] = useCompareFirst();
  /** Everything below compares with this one visit. */
  const previous = (compareFirst ? earlier.at(-1) : earlier[0]) ?? null;
  const charted = SCORE_KEYS.filter((k) => course.filter((v) => v.scores && v.scores[k] !== null).length > 1);
  const { table: totals, move, cellProps } = useGridKeys<HTMLDListElement>(charted.length, course.length);
  const met = r.criteria.flatMap((c, i) => (c.state === "met" ? [{ info: CRITERIA[i], criterion: c }] : []));
  const count = (state: VisitCriterion["state"], text: string) => {
    const n = r.criteria.filter((c) => c.state === state).length;
    return n > 0 ? [`${n} ${text}`] : [];
  };
  const others = [
    ...count("notMet", "not met"),
    ...count("afterPsychosis", "not looked at after a psychosis"),
    ...count("undetermined", "not determined"),
  ].join(", ");
  const total = r.scores.psychs;
  const statuses = new Set<Status>([r.status, ...met.flatMap(({ criterion }) => criterion.phase ?? [])]);
  const elsewhere = (inForm: string) => (inForm === place.form ? null : "in the other form");
  const since = previous && eventLabel(previous.event);

  return (
    <FormSummary
      text="Both forms of the interview, past month. Click anything to go to its variable."
      inShort={`${STATUS_LABELS[r.status]}, PSYCHS total ${total ?? `missing (${noTotalText(r)})`}`}
      actions={
        <>
          {earlier.length > 1 && (
            <div role="group" aria-label="Compare with" className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Compare with</span>
              {earlier.map((v, i) => (
                <PressButton
                  key={v.event}
                  pressed={v === previous}
                  title={i === 0 ? "The previous visit with ratings" : "The first visit with ratings"}
                  onClick={() => setCompareFirst(i > 0)}
                >
                  {eventLabel(v.event)}
                </PressButton>
              ))}
            </div>
          )}
          <PsychsLegend statuses={statuses}>
            {charted.length > 0 && <SparkLegend now={eventLabel(event)} previous={since} />}
            <BarsLegend longer={r.version === "screening" ? "earlier in life" : "since the previous visit"} previous={since} />
          </PsychsLegend>
          <Button variant="outline" size="xs" asChild>
            <Link href={acrossHref}>
              <Table2 /> Across visits
            </Link>
          </Button>
        </>
      }
    >
      <SummaryPart
        title="Result"
        hint={
          <>
            <p>What the interview concludes at this visit: a status, and three totals of the past month.</p>
            <p>{TERMS.chr}</p>
            <p>{TERMS.interviews}</p>
            <p>
              The totals can move in different directions: the PSYCHS total adds up all 15 symptoms, the SIPS total only counts
              the most severe one of each item, and the CAARMS total also counts how often they occur.
            </p>
          </>
        }
        text={since ? `Compared with ${since}` : "The first PSYCHS of this subject"}
      >
        <div className="flex flex-wrap items-stretch gap-x-6 gap-y-3">
          <StatusCard result={r} previous={previous} event={event} place={place} />
          <dl
            ref={totals}
            onKeyDown={move}
            // With the lines, all three stay in one row down to 40rem: beside the status, or below it.
            className={cn("flex flex-wrap gap-x-5 gap-y-3", charted.length > 0 && "min-w-0 flex-1 basis-[min(100%,40rem)]")}
          >
            {SCORE_KEYS.map((k) => (
              <Total key={k} score={k} result={r} previous={previous}>
                {charted.includes(k) && (
                  <TotalCourse
                    score={k}
                    course={course}
                    hrefs={courseHrefs}
                    event={event}
                    previous={previous}
                    cell={(i) => cellProps(charted.indexOf(k), i)}
                  />
                )}
              </Total>
            ))}
          </dl>
        </div>
      </SummaryPart>

      <SummaryPart
        title="Symptoms"
        hint={
          <>
            <p>The interviewer rates 15 positive symptoms from 0 (absent) to 6 (psychotic). {TERMS.positive}</p>
            <p>Attenuated, 3 to 5: like a symptom of psychosis, but weaker.</p>
          </>
        }
        text="Highest severity in the past month, 0 to 6. The lines mark 3 (attenuated) and 6 (psychotic)."
      >
        {since && (
          <p className="mb-1 flex flex-wrap gap-x-4 gap-y-1 px-1.5 text-[11px] text-muted-foreground" aria-hidden>
            <Key className="h-1.5 bg-(--viz-1)">{eventLabel(event)}</Key>
            <Key className="h-3.5 bg-(--viz-before)">{since}</Key>
          </p>
        )}
        {/* By its own width: the sidebar and the list of forms take a lot of the window. A bar needs 26rem. */}
        <div className="@container/symptoms">
          <div className="grid gap-x-8 gap-y-2 @min-[54rem]/symptoms:grid-cols-2">
            {COLUMNS.map((groups) => (
              <div key={groups[0]}>
                {groups.map((group) => {
                  const symptoms = SYMPTOMS.filter((s) => s.group === group);
                  return (
                    <section key={group}>
                      <h4 className="px-1.5 py-1 text-[11px] text-muted-foreground">
                        <Hint
                          card={
                            <>
                              <p>{SYMPTOM_GROUP_TEXTS[group]}. In the form:</p>
                              <ul>
                                {symptoms.map((s) => (
                                  <li key={s.n} className="grid grid-cols-[1.75rem_1fr]">
                                    <span className="text-muted-foreground">{symptomCode(s.n)}</span>
                                    {s.formTitle}
                                  </li>
                                ))}
                              </ul>
                            </>
                          }
                        >
                          {SYMPTOM_GROUPS[group]}
                        </Hint>
                        {elsewhere(formOfSymptom(r.version, symptoms[0].n)) && " · in the other form"}
                      </h4>
                      <ul>
                        {symptoms.map((s) => (
                          <li key={s.n}>
                            <SymptomBar symptom={s} result={r} previous={previous} event={event} place={place} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </SummaryPart>

      <SummaryPart
        title="Criteria met"
        hint={
          <>
            <p>{TERMS.criteria}</p>
            <p>{TERMS.chr}</p>
          </>
        }
        text={[elsewhere(formOfCriteria(r.version)) && "In the other form.", others && `Others: ${others}`]
          .filter(Boolean)
          .join(" ")}
      >
        {met.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No criteria are {r.criteria.some((c) => c.state === "undetermined") && "known to be "}met at this visit.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {met.map(({ info, criterion }) => (
              <li key={info.key}>
                <CriterionLink info={info} criterion={criterion} result={r} previous={previous} event={event} place={place} />
              </li>
            ))}
          </ul>
        )}
      </SummaryPart>
    </FormSummary>
  );
}

function StatusCard({
  result: r,
  previous,
  event,
  place,
}: {
  result: PsychsResult;
  previous: EarlierVisit | null;
  event: string;
  place: Place;
}) {
  const field = psychsVar(r.version, "ac31");
  const plain = r.status === "never" || r.status === "undetermined";
  const before = previous?.result.status;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <VariableLink
          place={place}
          inForm={formOfCriteria(r.version)}
          field={field}
          className={cn(LINK, "block max-w-sm border px-2.5 py-1.5 text-xs")}
        >
          <span className="flex items-center gap-1.5">
            <StatusMark status={r.status} />
            <span className={cn("text-sm", !plain && "font-medium")}>
              {STATUS_LABELS[r.status]}
              {r.psychosis && `: ${PSYCHOSIS_SHORT[r.psychosis].toLowerCase()}`}
            </span>
          </span>
          <span className="block text-muted-foreground">
            {r.psychosis ? PSYCHOSIS_TEXTS[r.psychosis] : `${STATUS_TEXTS[r.status]}.`}
          </span>
          {previous && before && (
            <span className={cn("block", before === r.status ? "text-muted-foreground" : "font-medium")}>
              {before === r.status
                ? `Same as at ${eventLabel(previous.event)}`
                : `${eventLabel(previous.event)}: ${STATUS_LABELS[before]}`}
            </span>
          )}
        </VariableLink>
      </TooltipTrigger>
      <TooltipCard className="max-w-80 space-y-1.5">
        <div className="font-medium">
          {STATUS_LABELS[r.status]} · {eventLabel(event)}
        </div>
        <div>{STATUS_DETAILS[r.status]}.</div>
        <div className="text-muted-foreground">{TERMS.chr}</div>
        <div className="font-mono text-[11px] text-muted-foreground">{field}</div>
      </TooltipCard>
    </Tooltip>
  );
}

/** Names a color of the bars. */
const Key = ({ className, children }: { className: string; children: ReactNode }) => (
  <span className="flex items-center gap-1.5">
    <span className={cn("w-5 rounded-r-[3px]", className)} />
    {children}
  </span>
);

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

/** "▲ +2, was 3": the same for totals and symptoms. Without a value now, only the one before. */
const Change = ({ value, before, className }: { value: number | null; before: number; className?: string }) => (
  <span className={cn("flex items-center gap-1 whitespace-nowrap text-muted-foreground tabular-nums", className)}>
    <ChangeMark value={value} before={before} />
    {value === before ? "No change" : `${value === null ? "" : `${signed(value - before)}, `}was ${before}`}
  </span>
);

function Total({
  score,
  result,
  previous,
  children,
}: {
  score: ScoreKey;
  result: PsychsResult;
  previous: EarlierVisit | null;
  /** Its course, next to the number. */
  children: ReactNode;
}) {
  const { label, max, text, groups, parts } = SCORES[score];
  const values = partsOf(result.ratings, score);
  const value = result.scores[score];
  const before = previous?.result.scores[score] ?? null;
  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)] grid-rows-[auto_1fr] gap-x-3 py-1.5 text-xs",
        children && "max-w-76 min-w-0 flex-1 basis-50",
      )}
    >
      <dt className="text-muted-foreground">
        <Hint
          card={
            <>
              <p className="font-medium">{label}</p>
              <p>{text}.</p>
              {parts && (
                <table className="w-full">
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th className="pr-3 font-normal" colSpan={2}>
                        {score === "sips" ? "Item of the SIPS" : "Item of the CAARMS"}
                      </th>
                      <th className="pr-3 font-normal">In the PSYCHS</th>
                      <th className="text-right font-normal">Here</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parts.map((p, i) => (
                      <tr key={p.code}>
                        <td className="pr-2 text-muted-foreground">{p.code}</td>
                        <td className="pr-3">{p.label}</td>
                        <td className="pr-3">{symptomCodes(groups[i])}</td>
                        <td className="text-right tabular-nums">{values[i] ?? "·"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p>
                From 0 to {max}, over the past month. Higher means more or more severe{score === "caarms" && " or more frequent"}{" "}
                symptoms. It isn’t a diagnosis, and has no variable in the form: it is worked out here from the ratings.
              </p>
            </>
          }
        >
          {label}
        </Hint>
      </dt>
      <dd>
        {value === null ? (
          <span className="text-muted-foreground">{noTotalText(result)}</span>
        ) : (
          <>
            <span className="text-lg leading-6 font-semibold tabular-nums">{value}</span>
            <span className="text-muted-foreground"> of {max}</span>
            {before !== null && <Change value={value} before={before} />}
          </>
        )}
      </dd>
      {children && <dd className="col-start-2 row-span-2 row-start-1">{children}</dd>}
    </div>
  );
}

/** A total at all visits, with this one and the one compared with marked. */
function TotalCourse({
  score,
  course,
  hrefs,
  event,
  previous,
  cell,
}: {
  score: ScoreKey;
  course: CourseVisit[];
  hrefs: (string | null)[];
  event: string;
  previous: EarlierVisit | null;
  cell: (column: number) => object;
}) {
  const { label, max } = SCORES[score];
  const values = course.map((v) => v.scores?.[score] ?? null);
  const now = values[course.findIndex((v) => v.event === event)];
  return (
    <SparkTrend
      // It has no numbers on its axis, so that a few points must not look like a swing.
      max={Math.max(axisMax(values, max), max / 3)}
      from={eventShortLabel(course[0].event)}
      to={eventShortLabel(course.at(-1)!.event)}
      cellProps={cell}
      points={course.map((v, i) => {
        const value = values[i];
        const mark = v.event === event ? "now" : v.event === previous?.event ? "before" : null;
        const text = value !== null ? `${value} of ${max}` : v.scores ? noTotalText(v) : "No PSYCHS";
        const role = mark && (mark === "now" ? "The visit of this page" : "The visit it is compared with");
        return {
          key: v.event,
          value,
          mark,
          href: hrefs[i],
          label: [`${label}, ${eventLabel(v.event)}: ${text}`, role].filter(Boolean).join(", "),
          tooltip: (
            <TooltipCard className="space-y-0.5">
              <div className="font-medium">
                {label} · {eventLabel(v.event)}
              </div>
              <div className="tabular-nums">{text}</div>
              {mark !== "now" && value !== null && now !== null && (
                <div className="text-muted-foreground tabular-nums">
                  {eventLabel(event)}: {now}
                </div>
              )}
              {role && <div className="text-muted-foreground">{role}</div>}
            </TooltipCard>
          ),
        };
      })}
    />
  );
}

function SymptomBar({
  symptom: s,
  result: r,
  previous,
  event,
  place,
}: {
  symptom: Symptom;
  result: PsychsResult;
  previous: EarlierVisit | null;
  event: string;
  place: Place;
}) {
  const rating = r.ratings[s.n - 1];
  const { severity } = rating;
  const field = psychsVar(r.version, `${s.n}d1`);
  const peak = longerPeak(rating);
  const before = previous?.result.ratings[s.n - 1].severity ?? null;
  const changed = before !== null && before !== severity;
  const longer = r.version === "screening" ? "earlier in life" : "since the previous visit";
  // The card covers other rows, so it must not stay open under a pointer on its way to them.
  return (
    <Tooltip disableHoverableContent>
      <TooltipTrigger asChild>
        <VariableLink
          place={place}
          inForm={formOfSymptom(r.version, s.n)}
          field={field}
          aria-label={[
            `${symptomName(s.n)}: ${severity === null ? "not rated" : severityText(severity)}`,
            ...(peak === null ? [] : [`${peak} ${longer}`]),
            ...(changed ? [`was ${before} at ${eventLabel(previous!.event)}`] : []),
          ].join(", ")}
          className={cn(
            LINK,
            "grid grid-cols-[1.5rem_minmax(0,1fr)_3rem_3rem_4.75rem] items-center gap-x-2 px-1.5 py-0.5 text-xs",
            "@min-[26rem]/symptoms:grid-cols-[1.5rem_10.5rem_minmax(3rem,1fr)_3rem_4.75rem]",
          )}
        >
          <span className="text-muted-foreground tabular-nums">{symptomCode(s.n)}</span>
          <span className={cn("truncate", !severity && "text-muted-foreground")}>{s.label}</span>
          <RatingBar value={severity} reach={peak} previous={before} />
          <span
            className={cn("tabular-nums", !severity && "text-muted-foreground", (severity ?? 0) >= ATTENUATED && "font-semibold")}
          >
            {severity ?? "·"}
            {peak !== null && <span className="text-[10px] font-medium"> max {peak}</span>}
          </span>
          <span>{changed && <Change value={severity} before={before} className="text-[11px]" />}</span>
        </VariableLink>
      </TooltipTrigger>
      <RatingCard
        symptom={s}
        rating={rating}
        event={event}
        previous={previous ? { event: previous.event, severity: before } : undefined}
        field={field}
        explain
      />
    </Tooltip>
  );
}

function CriterionLink({
  info,
  criterion: c,
  result,
  previous,
  event,
  place,
}: {
  info: CriterionInfo;
  criterion: VisitCriterion;
  result: PsychsResult;
  previous: EarlierVisit | null;
  event: string;
  place: Place;
}) {
  const isPsychosis = info.key === "psychosis";
  const before = previous?.result.criteria.find((x) => x.key === info.key);
  // A psychosis says by itself whether it is new.
  const change =
    isPsychosis || !previous || !before
      ? null
      : before.state === "notMet"
        ? `${eventLabel(previous.event)}: Not met`
        : before.state === "met" && before.phase !== c.phase
          ? `${eventLabel(previous.event)}: ${criterionText(before, false)}`
          : null;
  const names = c.symptoms.map(symptomName);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <VariableLink
          place={place}
          inForm={formOfCriteria(result.version)}
          field={c.field}
          className={cn(LINK, "block h-full max-w-xs border px-2.5 py-1.5 text-xs")}
        >
          <span className="flex items-center gap-1.5">
            <CriterionMark criterion={c} isPsychosis={isPsychosis} />
            <span className="text-sm font-medium">{info.label}</span>
          </span>
          <span className="block text-muted-foreground">
            {[criterionText(c, false), names.join(", ")].filter(Boolean).join(" · ")}
          </span>
          {change && <span className="block font-medium">{change}</span>}
        </VariableLink>
      </TooltipTrigger>
      <CriterionCard
        title={info.label}
        text={info.text}
        criterion={c}
        hasPhases={info.symptomFields !== null}
        symptoms={c.symptoms}
        event={event}
      />
    </Tooltip>
  );
}
