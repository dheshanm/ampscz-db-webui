import { classFamily } from "@/lib/medications";
import { cn } from "@/lib/utils";

/**
 * The color of a medication class, as on the medication timeline. Always next to the name of the
 * class or of a drug, so that the color is never the only cue.
 */
export function ClassSwatch({ medClass, className }: { medClass: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-sm", className)}
      style={{ background: classFamily(medClass).color }}
    />
  );
}
