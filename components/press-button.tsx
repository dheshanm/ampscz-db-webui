import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn, SELECTED } from "@/lib/utils";

/** Small button that stays pressed: a choice, or a highlight that is on. */
export function PressButton({
  pressed,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "aria-pressed"> & { pressed: boolean }) {
  return (
    <Button
      size="xs"
      variant="outline"
      aria-pressed={pressed}
      className={cn(pressed ? SELECTED : "text-muted-foreground", className)}
      {...props}
    />
  );
}
