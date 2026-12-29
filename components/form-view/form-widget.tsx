import type { ReactNode } from "react";
import { SchizotypalWidget } from "@/components/scid/schizotypal-widget";
import { ScidWidget } from "@/components/scid/scid-widget";
import { hasSummary, type SummaryForm } from "@/lib/form-summaries";
import type { Scope } from "@/lib/routes";
import { SCID_FORM } from "@/lib/scid/catalog";
import { SCHIZOTYPAL_FORM } from "@/lib/scid/schizotypal";

export interface FormWidgetProps {
  subjectId: string;
  event: string;
  scope: Scope;
  /** All of the subject's values by event (getSubjectValues). */
  values: Record<string, Record<string, unknown>>;
}

/** Forms with a summary above their variables. One renders nothing if the visit has nothing to sum up. */
const WIDGETS: Record<SummaryForm, (props: FormWidgetProps) => ReactNode> = {
  [SCID_FORM]: ScidWidget,
  [SCHIZOTYPAL_FORM]: SchizotypalWidget,
};

export function FormWidget({ form, ...props }: FormWidgetProps & { form: string }) {
  if (!hasSummary(form)) return null;
  const Widget = WIDGETS[form];
  return <Widget {...props} />;
}
