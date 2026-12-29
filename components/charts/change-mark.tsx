import { cn } from "@/lib/utils";

/**
 * For scores where more is worse: a red triangle up or a green one down. Nothing without a change. Text next to it
 * has to say the values.
 */
export function ChangeMark({ value, before, className }: { value: number | null; before: number | null; className?: string }) {
  if (value === null || before === null || value === before) return null;
  const worse = value > before;
  return (
    <svg
      aria-hidden
      viewBox="0 0 10 10"
      className={cn("inline-block size-2.5 shrink-0", worse ? "fill-(--viz-worse)" : "fill-(--viz-better)", className)}
    >
      <path d={worse ? "M5 1 L10 9 H0 Z" : "M5 9 L10 1 H0 Z"} />
    </svg>
  );
}
