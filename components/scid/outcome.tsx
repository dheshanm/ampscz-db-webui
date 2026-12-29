import { TooltipCard } from "@/components/tooltip-card";
import { eventLabel } from "@/lib/events";
import type { Diagnosis } from "@/lib/scid/catalog";
import type { VisitOutcome } from "@/lib/scid/history";

/** The words for a result, shared by the Diagnoses tab and the summary above the form. */

type Named = Pick<Diagnosis, "label" | "group" | "current" | "past">;

/** In a few words; what "current" means for the diagnosis is in the tooltip. */
export function outcomeText({ group }: Pick<Named, "group">, o: VisitOutcome): string {
  switch (o.state) {
    case "met":
      if (group === "substance") return o.time === "current" ? "Past year" : "Earlier";
      return o.time === "current" ? "Current" : o.time === "past" ? "Past" : "Met";
    case "unclear":
      return "Unclear";
    case "notMet":
      return o.partial ? "Not in the past year" : "Not met";
    default:
      return "Not assessed";
  }
}

/** Number of criteria, severity, remission, type. */
export function outcomeDetails(o: VisitOutcome): string | null {
  const count = o.state === "met" && o.count ? [`${o.count.n} of ${o.count.of} criteria`] : [];
  return [...count, ...o.details].join(" · ") || null;
}

export function OutcomeCard({ diagnosis: d, outcome: o, event }: { diagnosis: Named; outcome: VisitOutcome; event: string }) {
  const details = outcomeDetails(o);
  return (
    <TooltipCard className="max-w-72 space-y-1">
      <div className="font-medium">
        {d.label} · {eventLabel(event)}
      </div>
      {o.state === "met" && (
        <div>
          Met. {o.time === null ? "The form doesn’t say whether it is current." : `${o.time === "current" ? d.current : d.past}.`}
        </div>
      )}
      {o.state === "notAssessed" && <div>Nothing recorded at this visit settles it.</div>}
      {o.state === "notMet" && (
        <div>{o.partial ? `Not met in the ${d.current.toLowerCase()}; the time before wasn’t assessed.` : "Not met."}</div>
      )}
      {o.reason && <div>{o.reason}</div>}
      {o.metEarlier && (
        <div>
          Met at {eventLabel(o.metEarlier)}. Later SCIDs ask for updates since the last one, so earlier episodes may not have been
          asked about again.
        </div>
      )}
      {details && <div className="text-muted-foreground">{details}</div>}
      <div className="font-mono text-[11px] text-muted-foreground">{o.field}</div>
    </TooltipCard>
  );
}
