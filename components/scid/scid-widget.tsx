import type { FormWidgetProps } from "@/components/form-view/form-widget";
import { routes } from "@/lib/routes";
import { summarizeVisit } from "@/lib/scid/visit";
import { ScidSummary } from "./scid-summary";

/** Above the SCID form of a visit. */
export function ScidWidget({ subjectId, event, scope, values }: FormWidgetProps) {
  const summary = summarizeVisit(values, event);
  return summary && <ScidSummary event={event} summary={summary} acrossHref={routes.diagnoses(subjectId, scope)} />;
}
