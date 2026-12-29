import type { ReactNode } from "react";

/** Above a table of a subject's tab: what it shows, its legend, and its settings to the right. */
export function TabHeading({
  title,
  text,
  legend,
  children,
}: {
  title: string;
  text: string;
  legend?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-xs text-muted-foreground">{text}</p>
      {legend}
      <div className="ml-auto text-xs">{children}</div>
    </div>
  );
}
