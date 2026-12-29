import type { FormWidgetProps } from "@/components/form-view/form-widget";
import { summarizePsychs } from "@/lib/psychs/visit";
import { routes } from "@/lib/routes";
import { PsychsSummary } from "./psychs-summary";

/** Above both PSYCHS forms of a visit: the whole interview. */
export function PsychsWidget({ form, subjectId, event, scope, values }: FormWidgetProps) {
  const summary = summarizePsychs(values, event, form);
  return (
    summary && (
      <PsychsSummary
        form={form}
        event={event}
        summary={summary}
        otherHref={routes.form(subjectId, event, summary.otherForm, scope)}
        courseHrefs={summary.course.map((v) => v.form && routes.form(subjectId, v.event, v.form, scope))}
        acrossHref={routes.psychs(subjectId, scope)}
      />
    )
  );
}
