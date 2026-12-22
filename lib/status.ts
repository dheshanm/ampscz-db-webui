/** REDCap form status (`<form>_complete`) presentation. */

export type StatusKey = "complete" | "unverified" | "incomplete" | "data" | "none";

export function statusKey(status: number | undefined, hasData: boolean): StatusKey {
  if (status === 2) return "complete";
  if (status === 1) return "unverified";
  if (status === 0) return "incomplete";
  return hasData ? "data" : "none";
}

export const STATUS_META: Record<StatusKey, { label: string; dot: string; cell: string }> = {
  complete: {
    label: "Complete",
    dot: "bg-emerald-500",
    cell: "bg-emerald-500/85 text-white hover:bg-emerald-600",
  },
  unverified: {
    label: "Unverified",
    dot: "bg-amber-400",
    cell: "bg-amber-400/90 text-amber-950 hover:bg-amber-500",
  },
  incomplete: {
    label: "Incomplete",
    dot: "bg-rose-500",
    cell: "bg-rose-500/85 text-white hover:bg-rose-600",
  },
  data: {
    label: "Data, no status",
    dot: "bg-sky-400",
    cell: "bg-sky-400/70 text-sky-950 hover:bg-sky-500/80 dark:bg-sky-400/90 dark:hover:bg-sky-500",
  },
  none: { label: "No record", dot: "bg-muted", cell: "bg-transparent" },
};
