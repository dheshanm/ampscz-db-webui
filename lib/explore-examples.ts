import { routes } from "./routes";

/** Questions on the start page of Explore. */
export const EXAMPLES: { title: string; detail: string; href: string }[] = [
  {
    title: "When were the SOFAS follow-ups done?",
    detail: "Interviews per month, colored by visit",
    href: routes.explore({ field: "chrsofas_interview_date_fu", split: "event" }),
  },
  {
    title: "Do visits happen on schedule?",
    detail: "The same interviews in days since consent",
    href: routes.explore({ field: "chrsofas_interview_date_fu", split: "event", axis: "day" }),
  },
  {
    title: "How did enrollment go?",
    detail: "Consents per month, colored by network",
    href: routes.explore({ field: "chric_consent_date", split: "network" }),
  },
  {
    title: "Are the cohorts balanced by sex?",
    detail: "Sex assigned at birth, colored by cohort",
    href: routes.explore({ field: "chrdemo_sexassigned", split: "cohort" }),
  },
];
