import { PSYCHS_FORMS } from "./psychs/catalog";
import { SCID_FORM } from "./scid/catalog";
import { SCHIZOTYPAL_FORM } from "./scid/schizotypal";

/** Forms with a summary above their variables (components/form-view/form-widget.tsx). */
export const SUMMARY_FORMS = [SCID_FORM, SCHIZOTYPAL_FORM, ...PSYCHS_FORMS] as const;
export type SummaryForm = (typeof SUMMARY_FORMS)[number];

export const hasSummary = (form: string): form is SummaryForm => (SUMMARY_FORMS as readonly string[]).includes(form);
