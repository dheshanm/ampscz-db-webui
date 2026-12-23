"use client";

import { createContext, useContext } from "react";
import type { ResolvedRefs } from "@/lib/piping";

export interface FormContextValue {
  form: string;
  event: string;
  /** Values of the variables that labels and branching logic refer to. */
  refs: ResolvedRefs;
  /** Variable that the URL points to. */
  linked: string | null;
  /** URL of this page, pointing to a variable. */
  linkTo: (field: string) => string;
}

export const FormContext = createContext<FormContextValue | null>(null);

export function useFormContext(): FormContextValue {
  const ctx = useContext(FormContext);
  if (!ctx) throw new Error("useFormContext outside FormRenderer");
  return ctx;
}

export const rowId = (field: string) => `field-${field}`;

/** Clears the app header (48px) and the find bar. */
export const SCROLL_MARGIN = "scroll-mt-28";

/** False if the row isn't on the page (e.g. filtered out). */
export function scrollToId(id: string): boolean {
  const el = document.getElementById(id);
  el?.scrollIntoView({ block: "start" });
  return el !== null;
}
