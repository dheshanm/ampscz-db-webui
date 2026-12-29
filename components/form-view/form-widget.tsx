import type { ReactNode } from "react";
import { ScidWidget } from "@/components/scid/scid-widget";
import type { Scope } from "@/lib/routes";
import { SCID_FORM } from "@/lib/scid/catalog";

export interface FormWidgetProps {
  subjectId: string;
  event: string;
  scope: Scope;
  /** All of the subject's values by event (getSubjectValues). */
  values: Record<string, Record<string, unknown>>;
}

/** Forms with a summary above their variables. One renders nothing if the visit has nothing to sum up. */
const WIDGETS: Record<string, (props: FormWidgetProps) => ReactNode> = {
  [SCID_FORM]: ScidWidget,
};

export function FormWidget({ form, ...props }: FormWidgetProps & { form: string }) {
  const Widget = Object.hasOwn(WIDGETS, form) ? WIDGETS[form] : null;
  return Widget && <Widget {...props} />;
}
