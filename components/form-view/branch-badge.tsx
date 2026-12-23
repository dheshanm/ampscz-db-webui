"use client";

import { GitBranch } from "lucide-react";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import type { BranchResult } from "@/lib/branching";
import { eventLabel } from "@/lib/events";
import { refsIn, type ResolvedRefs } from "@/lib/piping";
import { cn } from "@/lib/utils";
import { useFormContext } from "./form-context";

function headline(branch: BranchResult | undefined): string {
  if (!branch) return "Branching logic is ignored";
  if (branch.show === null) return "The condition could not be evaluated";
  return branch.show ? "Shown because its condition is true" : "Hidden in REDCap because its condition is false";
}

/** Missing-data codes among the values that decided the result. */
export function missingCodesRead(branch: BranchResult | undefined, refs: ResolvedRefs): string[] {
  const codes = (branch?.reads ?? []).flatMap((k) => (refs[k]?.state === "missing" ? [refs[k].text] : []));
  return [...new Set(codes)];
}

/** Says whether a field's branching logic holds, and on hover why. `branch` is undefined while logic is ignored. */
export function BranchBadge({ logic, branch }: { logic: string; branch?: BranchResult }) {
  const { refs } = useFormContext();
  const state = branch === undefined ? "" : branch.show === true ? " ✓" : branch.show === false ? " ✗" : " ?";
  const missing = missingCodesRead(branch, refs);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex cursor-help items-center gap-0.5 rounded-sm text-[10px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
            branch?.show === true && "text-emerald-700 dark:text-emerald-400",
            branch?.show === false && "text-amber-700 dark:text-amber-400",
            (branch === undefined || branch.show === null) && "text-muted-foreground",
          )}
        >
          <GitBranch className="size-3" /> branching{state}
        </button>
      </TooltipTrigger>
      <TooltipCard className="space-y-2">
        <div className="text-sm font-medium">{headline(branch)}</div>
        {branch?.error && <div>{branch.error}</div>}
        {branch && branch.reads.length > 0 && (
          <table>
            <thead>
              <tr className="text-left text-[11px] text-muted-foreground">
                <th className="pr-4 font-normal">Decided by</th>
                <th className="font-normal">Value</th>
              </tr>
            </thead>
            <tbody>
              {branch.reads.map((k) => (
                <ReadRow key={k} refKey={k} />
              ))}
            </tbody>
          </table>
        )}
        {missing.length > 0 && (
          <div>
            {missing.join(", ")} {missing.length > 1 ? "are missing-data codes" : "is a missing-data code"}, not a real
            value, so this result may be misleading.
          </div>
        )}
        <div className="border-t pt-2">
          <div className="text-[11px] text-muted-foreground">Condition</div>
          <code className="break-words whitespace-pre-wrap">{logic}</code>
        </div>
      </TooltipCard>
    </Tooltip>
  );
}

function ReadRow({ refKey }: { refKey: string }) {
  const { refs, event } = useFormContext();
  const { name, code, event: other } = refsIn(refKey)[0];
  const value = refs[refKey];
  return (
    <tr className="border-t align-top">
      <td className="py-0.5 pr-4">
        <code className="break-all">{code === undefined ? name : `${name}(${code})`}</code>
        {other && other !== event && <span className="text-muted-foreground"> · {eventLabel(other)}</span>}
      </td>
      <td className="py-0.5">
        {!value ? (
          <span className="text-muted-foreground">not in the dictionary</span>
        ) : value.state === "blank" ? (
          <span className="text-muted-foreground">blank</span>
        ) : (
          <>
            {value.code !== undefined && <code className="text-muted-foreground">{value.code} · </code>}
            {value.text}
            {value.state === "missing" && <span className="text-muted-foreground"> (missing code)</span>}
          </>
        )}
      </td>
    </tr>
  );
}
