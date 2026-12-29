"use client";

import { useParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useStoredFlag } from "@/components/use-stored-flag";
import { hasSummary } from "@/lib/form-summaries";
import { isPsychsForm } from "@/lib/psychs/catalog";
import { FOLDED_KEY } from "./form-summary";

/** Mirrors FormSummary, on the forms that have one. */
export function FormSummarySkeleton() {
  const { form } = useParams<{ form?: string }>();
  const [folded] = useStoredFlag(FOLDED_KEY);
  if (!form || !hasSummary(form)) return null;
  return (
    <div className="rounded-lg border">
      <div className="flex h-10 items-center gap-3 px-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3 w-72 max-w-full" />
      </div>
      {!folded && (
        <div className="divide-y border-t">
          {(isPsychsForm(form) ? ["h-14", "h-56", "h-14"] : ["h-12", "h-24", "h-28"]).map((height, i) => (
            <div key={i} className="grid gap-x-4 gap-y-2 px-3 py-3 md:grid-cols-[9rem_minmax(0,1fr)]">
              <Skeleton className="h-4 w-24" />
              <Skeleton className={height} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
