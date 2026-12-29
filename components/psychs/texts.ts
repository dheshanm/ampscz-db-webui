import { SYMPTOMS } from "@/lib/psychs/catalog";
import type { PsychosisTime, PsychsResult } from "@/lib/psychs/evaluate";

export const PSYCHOSIS_SHORT: Record<PsychosisTime, string> = {
  first: "First met",
  sinceLast: "Met again",
  earlier: "Met earlier",
};
export const PSYCHOSIS_TEXTS: Record<PsychosisTime, string> = {
  first: "The criteria are met for the first time at this visit.",
  sinceLast: "The criteria were met at an earlier visit, and again since the previous one.",
  earlier: "The criteria were met at an earlier visit, but not since the previous one.",
};

/** Why a visit has no total. */
export const noTotalText = ({ nRated }: Pick<PsychsResult, "nRated">) =>
  nRated < SYMPTOMS.length ? `${nRated} of ${SYMPTOMS.length} rated` : "Frequency missing";
