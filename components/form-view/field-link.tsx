"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import Link from "@/components/nav/app-link";
import { scrollToId } from "@/lib/scroll-to";
import { rowId } from "./form-context";

/** From a form's summary to one of its variables, further down on the same page. */
export function FieldLink({ field, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { field: string }) {
  const pathname = usePathname();
  const query = new URLSearchParams(useSearchParams().toString());
  const isCurrent = query.get("field") === field;
  query.set("field", field);
  return (
    <Link
      {...props}
      href={`${pathname}?${query}`}
      prefetch={false}
      scroll={false}
      onClick={(e) => {
        onClick?.(e);
        // The form scrolls to a new link by itself (FormRenderer). Doing it here would come before the history entry
        // is saved, and "back" would no longer return to the summary.
        if (isCurrent) scrollToId(rowId(field));
      }}
    />
  );
}
