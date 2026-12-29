import type { FormWidgetProps } from "@/components/form-view/form-widget";
import { routes } from "@/lib/routes";
import { evaluateSchizotypal } from "@/lib/scid/schizotypal";
import { SchizotypalSummary } from "./schizotypal-summary";

/** Above the schizotypal personality form. */
export function SchizotypalWidget({ subjectId, event, scope, values }: FormWidgetProps) {
  const result = evaluateSchizotypal(values[event] ?? {});
  return result && <SchizotypalSummary result={result} diagnosesHref={routes.diagnoses(subjectId, scope)} />;
}
