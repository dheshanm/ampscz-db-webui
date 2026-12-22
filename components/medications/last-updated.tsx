import { History } from "lucide-react";
import { ageText, daysBetween, formatStudyDay, type LastUpdates, studyDay, visitsSince } from "@/lib/medications";

/** Fill of the period after the last update: nothing is recorded there yet. */
export const NO_DATA_SHADE = "bg-foreground/7";

const FORM_LABELS: Record<string, string> = {
  current_pharmaceutical_treatment_floating_med_125: "Current medications 1–25",
  current_pharmaceutical_treatment_floating_med_2650: "Current medications 26–50",
  past_pharmaceutical_treatment: "Past medications",
};

/** When the current-medication form was last updated, and whether visits took place since. */
export function LastUpdated({
  updates,
  consent,
  visits,
  today,
}: {
  updates: LastUpdates;
  consent: string | null;
  /** Visit dates. */
  visits: string[];
  today: string;
}) {
  const { current } = updates;
  const later = current ? visitsSince(visits, current, today) : 0;
  const title = [
    "Date of last data entry, as recorded on the form:",
    ...updates.forms.map((f) => `${FORM_LABELS[f.sourceForm] ?? f.sourceForm}: ${f.date ?? "unknown"}`),
    ...(later > 0 ? ["", "Visits more than 30 days after the update: medication changes since then may not be recorded."] : []),
  ].join("\n");

  return (
    <span className="inline-flex cursor-help items-center gap-1.5 text-xs" title={title}>
      <History className="size-3.5 text-muted-foreground" aria-hidden />
      <span className="text-muted-foreground">Last updated</span>
      {current ? (
        <>
          <span className="font-medium tabular-nums">{current}</span>
          <span className="text-muted-foreground">
            ({consent && `${formatStudyDay(studyDay(current, consent))}, `}
            {ageText(daysBetween(current, today))})
          </span>
          {later > 0 && (
            <span className="font-medium text-amber-700 dark:text-amber-400">
              · {later} {later === 1 ? "visit" : "visits"} since
            </span>
          )}
        </>
      ) : (
        <span className="font-medium">unknown</span>
      )}
    </span>
  );
}
