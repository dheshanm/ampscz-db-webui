import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MISSING_FILL } from "@/components/subject/visit-table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Rating } from "@/lib/scid/evaluate";
import { type DiagnosisMarkKind, DiagnosisMark, RatingMark } from "./marks";

const SQUARES: [DiagnosisMarkKind, string][] = [
  ["current", "Met and current. What counts as current is in the tooltip."],
  ["past", "Met in the past, or the form doesn’t say when"],
  ["earlier", "Met at an earlier visit, not at this one"],
  ["unclear", "Inadequate information"],
];
const CIRCLES: [Rating, string][] = [
  ["threshold", "Threshold"],
  ["subthreshold", "Subthreshold"],
  ["absent", "Absent or false"],
];

/** Explains the marks, but only the ones in use. */
export function ScidLegend({
  marks,
  ratings,
  missing,
}: {
  marks: Set<DiagnosisMarkKind>;
  ratings: Set<Rating>;
  missing: boolean;
}) {
  const items: [string, ReactNode, string][] = [
    ...SQUARES.filter(([k]) => marks.has(k)).map(([k, text]): [string, ReactNode, string] => [
      k,
      <DiagnosisMark key={k} kind={k} />,
      text,
    ]),
    ...CIRCLES.filter(([k]) => ratings.has(k)).map(([k, text]): [string, ReactNode, string] => [
      k,
      <RatingMark key={k} rating={k} />,
      text,
    ]),
  ];
  if (ratings.has("unclear") && !marks.has("unclear"))
    items.push(["unclear-rating", <RatingMark key="" rating="unclear" />, "Inadequate information"]);
  if (missing)
    items.push([
      "missing",
      <span key="" className="h-3.5 w-5 rounded-sm border" style={MISSING_FILL} />,
      "No SCID at this visit",
    ]);
  if (items.length === 0) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant="ghost">
          <Info aria-hidden /> Legend
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-[calc(100vw-1rem)] text-xs" aria-label="Legend">
        <ul className="space-y-2">
          {items.map(([key, mark, text]) => (
            <li key={key} className="flex items-center gap-2.5">
              <span className="flex w-5 shrink-0 justify-center">{mark}</span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
