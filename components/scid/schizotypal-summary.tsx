"use client";

import { Table2 } from "lucide-react";
import { CriteriaGauge } from "@/components/charts/criteria-gauge";
import { FieldLink } from "@/components/form-view/field-link";
import { FormSummary, SummaryPart } from "@/components/form-view/form-summary";
import Link from "@/components/nav/app-link";
import { TooltipCard } from "@/components/tooltip-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { type NotedItem, type Schizotypal, SUSPICIOUS } from "@/lib/scid/schizotypal";
import { cn } from "@/lib/utils";
import { ScidLegend } from "./legend";
import { DiagnosisMark, RATING_LABELS, RatingMark } from "./marks";
import { PERSONALITY_MARKS, PERSONALITY_TEXTS } from "./personality-rows";

const LINK = "rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

export function SchizotypalSummary({ result: r, diagnosesHref }: { result: Schizotypal; diagnosesHref: string }) {
  const kind = PERSONALITY_MARKS[r.state];
  const text = PERSONALITY_TEXTS[r.state];
  const items = [...r.criteria, ...r.paranoid];
  return (
    <FormSummary
      text="As the interviewer coded it. Click anything to go to its variable below."
      inShort={`Schizotypal personality disorder: ${text.toLowerCase()}, ${r.count.n} of ${r.count.of} criteria`}
      actions={
        <>
          <ScidLegend
            marks={new Set(kind ? [kind] : [])}
            ratings={new Set(items.flatMap((i) => i.rating ?? []))}
            missing={false}
          />
          <Button variant="outline" size="xs" asChild>
            <Link href={diagnosesHref}>
              <Table2 /> All diagnoses
            </Link>
          </Button>
        </>
      }
    >
      <SummaryPart
        title="Result"
        text="Rated threshold. The line marks how many it takes, and no other disorder may explain them."
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <CriteriaGauge {...r.count} />
          <FieldLink field={r.field} title={r.field} className={cn(LINK, "block border px-2.5 py-1.5 text-xs")}>
            <span className="flex items-center gap-1.5">
              {kind && <DiagnosisMark kind={kind} />}
              <span className={cn("text-sm", r.state === "met" && "font-medium")}>Schizotypal personality disorder</span>
            </span>
            <span className="block text-muted-foreground">
              {text} · {r.reason ?? `${r.count.n} of ${r.count.of} criteria, not explained by another disorder`}
            </span>
          </FieldLink>
        </div>
      </SummaryPart>
      <SummaryPart title="Criteria" text="With the interviewer’s notes">
        <ul>
          {r.criteria.map((c) => (
            <li key={c.field}>
              <ItemLine item={c} />
              {c.field === SUSPICIOUS && (
                <ul className="ml-1.5 border-l pl-2" aria-label="Rated by these items">
                  {r.paranoid.map((p) => (
                    <li key={p.field}>
                      <ItemLine item={p} nested />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </SummaryPart>
    </FormSummary>
  );
}

function ItemLine({ item: i, nested }: { item: NotedItem; nested?: boolean }) {
  const quiet = !i.rating || i.rating === "absent";
  const line = (
    <FieldLink
      field={i.field}
      title={i.note ? undefined : i.field}
      className={cn(
        LINK,
        "grid grid-cols-[minmax(0,1fr)_7rem] items-baseline gap-x-3 px-1.5 py-1 text-xs lg:grid-cols-[16rem_7rem_minmax(0,1fr)]",
        // Its own indent (0.375rem margin, 1px line, 0.5rem padding) is taken off, so that the ratings line up.
        nested && "text-muted-foreground lg:grid-cols-[calc(15.125rem-1px)_7rem_minmax(0,1fr)]",
      )}
    >
      <span>{i.label}</span>
      <span className={cn("flex items-center gap-1.5", quiet ? "text-muted-foreground" : "text-foreground")}>
        {i.rating && <RatingMark rating={i.rating} />}
        {i.rating ? RATING_LABELS[i.rating] : "Not assessed"}
      </span>
      {i.note && <span className="col-span-2 truncate text-muted-foreground lg:col-span-1">{i.note}</span>}
    </FieldLink>
  );
  if (!i.note) return line;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{line}</TooltipTrigger>
      <TooltipCard className="space-y-1">
        <div className="font-medium">{i.label}</div>
        <div className="whitespace-pre-line">{i.note}</div>
        <div className="font-mono text-[11px] text-muted-foreground">{i.field}</div>
      </TooltipCard>
    </Tooltip>
  );
}
