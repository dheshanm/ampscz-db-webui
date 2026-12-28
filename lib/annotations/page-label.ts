import { eventLabel } from "../events";
import { humanize } from "../format";

/** Name of a subject's page, for a link to it: "Medications", "Premorbid Adjustment Scale · Month 2". */
export function pageLabel(path: string): string {
  const [, , , view, form] = path.split("?")[0].split("/");
  if (!view) return "Record status";
  if (!form) return humanize(view);
  return `${humanize(form)} · ${view === "longitudinal" ? "all visits" : eventLabel(view)}`;
}
