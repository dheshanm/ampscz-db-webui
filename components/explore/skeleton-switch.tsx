"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** The skeleton of a chart or of the start page. The URL is known on navigation, but not in the static shell. */
export function SkeletonSwitch({ chart, start }: { chart: ReactNode; start: ReactNode }) {
  return useSearchParams().has("field") ? chart : start;
}
