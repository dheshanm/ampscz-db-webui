import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { ChangeMark } from "@/components/charts/change-mark";
import { RatingBar } from "@/components/charts/rating-bar";
import { SeverityMark } from "@/components/charts/severity";
import { SparkDot } from "@/components/charts/spark-trend";
import { MISSING_FILL } from "@/components/subject/visit-table";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { type Status, STATUS_TEXTS, STATUSES } from "@/lib/psychs/catalog";
import { StatusMark } from "./marks";
import { ProductMark } from "./score-items";

const SEVERITY_ROWS: [values: number[], text: string][] = [
  [[0], "Absent"],
  [[1, 2], "Questionable, mild"],
  [[3, 4, 5], "Attenuated range: moderate, marked, severe but not psychotic"],
  [[6], "Psychotic and very severe"],
];

const SYMPTOMS_TITLE = "Symptoms, highest severity in the past month";

/** Explains the marks; of the statuses, only the ones in use. `children`: the parts below. */
export function PsychsLegend({ statuses, children }: { statuses: Set<Status>; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant="ghost">
          <Info aria-hidden /> Legend
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-[min(30rem,calc(100vw-1rem))] text-xs" aria-label="Legend">
        <div className="space-y-3">
          <Part title="Status and syndromes, as the form works them out">
            {STATUSES.filter((s) => statuses.has(s)).map((s) => (
              <Item key={s} mark={<StatusMark status={s} />}>
                {STATUS_TEXTS[s]}
              </Item>
            ))}
          </Part>
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** For the cells of the tab. */
export function SeverityLegend({ peaks }: { peaks: boolean }) {
  return (
    <Part title={SYMPTOMS_TITLE}>
      {SEVERITY_ROWS.map(([values, text]) => (
        <Item
          key={text}
          mark={values.map((v) => (
            <SeverityMark key={v} value={v} className="h-5 w-5" />
          ))}
        >
          {text}
        </Item>
      ))}
      {peaks && <Item mark="3 max 5">It was higher since the previous visit, before the past month</Item>}
      <Item mark="·">Not rated</Item>
    </Part>
  );
}

export function ProductLegend() {
  return (
    <Part title="Items of the CAARMS total">
      <Item mark={<ProductMark value={12} max={36} className="w-14 px-0" />}>
        Severity × frequency in the past month, from 0 to 36, of the symptom where it is highest
      </Item>
    </Part>
  );
}

export function VisitsLegend({ missing }: { missing: boolean }) {
  return (
    <Part title="Visits">
      <Item mark={<span className="h-px w-5 bg-(--viz-1)" />}>
        One column per visit, whatever the time between them: the slope of the line is not a speed
      </Item>
      {missing && (
        <Item mark={<span className="h-3.5 w-5 rounded-sm border" style={MISSING_FILL} />}>No PSYCHS at this visit</Item>
      )}
    </Part>
  );
}

/** For the lines next to the totals of the summary. */
export function SparkLegend({ now, previous }: { now: string; previous: string | null }) {
  return (
    <Part title="Totals over the visits">
      <Item mark={<SparkDot mark="now" />}>This visit, {now}</Item>
      {previous && <Item mark={<SparkDot mark="before" />}>Compared with, {previous}</Item>}
      <Item mark={<span className="h-px w-5 bg-(--viz-1)" />}>
        Evenly spaced visits, whatever the time between them. Each total has its own scale: compare the numbers, not the heights
      </Item>
    </Part>
  );
}

/** For the bars of the summary. `longer`: the time frame of the ticks. */
export function BarsLegend({ longer, previous }: { longer: string; previous: string | null }) {
  return (
    <Part title={SYMPTOMS_TITLE}>
      <Item mark={<RatingBar value={2} className="w-14" />}>0 (absent) to 6. The lines mark 3 and 6</Item>
      <Item mark={<RatingBar value={4} className="w-14" />}>From 3: attenuated range. At 6: psychotic and very severe</Item>
      <Item mark={<RatingBar value={2} reach={5} className="w-14" />}>It was higher {longer}, here 5 (max 5)</Item>
      {previous && (
        <>
          <Item mark={<RatingBar value={2} previous={4} className="w-14" />}>Grey: at {previous}. It went down, from 4 to 2</Item>
          <Item mark={<RatingBar value={4} previous={2} className="w-14" />}>It went up, from 2 to 4</Item>
          <Item
            mark={
              <span className="flex items-center gap-2">
                <ChangeMark value={4} before={2} />
                <ChangeMark value={2} before={4} />
              </span>
            }
          >
            Up is worse (red), down is better (green)
          </Item>
        </>
      )}
      <Item mark="·">Not rated</Item>
    </Part>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 font-medium">{title}</div>
      <ul className="space-y-1.5">{children}</ul>
    </div>
  );
}

const Item = ({ mark, children }: { mark: ReactNode; children: ReactNode }) => (
  <li className="flex items-center gap-2.5">
    <span className="flex w-16 shrink-0 justify-center gap-0.5 tabular-nums">{mark}</span>
    <span>{children}</span>
  </li>
);
