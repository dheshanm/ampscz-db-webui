export { cn } from "cn";

/** For results next to filters: dims them while an ancestor `.group` has pending (`data-pending`) controls. */
export const DIM_WHILE_PENDING = "transition-opacity group-has-data-pending:opacity-50";

/**
 * The selected one among bordered buttons or links, the others being muted. The fill is that of a
 * toggle (components/ui/toggle.tsx); the border tells it apart where the fill is hard to see.
 */
export const SELECTED =
  "border-foreground/50 bg-foreground/10 text-foreground hover:bg-foreground/15 dark:border-foreground/50 dark:bg-foreground/20 dark:hover:bg-foreground/25";

/** Makes a line of small text 24px tall for the pointer, without moving anything. Needs a positioned element. */
export const HIT_AREA = "before:absolute before:-inset-x-1 before:-inset-y-1";
