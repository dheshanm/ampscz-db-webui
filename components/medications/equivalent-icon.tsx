import { Scale } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Beside the name of a drug that is on the Dose equivalents page. Struck through: it has no value
 * there. `strong`: that makes a derived dose measure NA (amber, as for a missing field).
 */
export function EquivalentIcon({ hasValue, strong }: { hasValue: boolean; strong: boolean }) {
  return (
    <Scale
      aria-hidden
      className={cn(
        "shrink-0",
        hasValue ? "size-3" : "size-3.5",
        !hasValue && strong ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
      )}
    >
      {/* Like the "off" icons of Lucide, which has none for the scale. The gap keeps the line apart from it when small. */}
      {!hasValue && (
        <>
          <path d="m2 2 20 20" strokeWidth={8} strokeLinecap="butt" className="stroke-background" />
          <path d="m2 2 20 20" strokeWidth={2.5} />
        </>
      )}
    </Scale>
  );
}

/** The same in words. */
export const equivalentText = (hasValue: boolean, strong: boolean) =>
  hasValue
    ? "Click to see its dose equivalent"
    : `No dose equivalent${strong ? ": makes dose measures NA" : ". Not part of the dose measures"}. Click to see why`;
