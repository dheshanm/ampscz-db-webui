import type { ReactNode } from "react";

/** The page's title, shown in the app header (`app/(app)/@header`). */
export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="truncate text-base font-semibold tracking-tight">{children}</h1>;
}
