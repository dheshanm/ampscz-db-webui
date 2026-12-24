"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { ClassSwatch } from "@/components/class-swatch";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTableParams } from "./use-table-params";

/**
 * Side sheet with the subjects taking `drug`. The URL opens it, so that it can be linked to and is
 * still there on *Back* from a subject. Closing makes no request.
 */
export function SubjectsSheet({
  drug,
  name,
  medClass,
  description,
  children,
}: {
  drug: string;
  name: string;
  medClass: string | null;
  description: ReactNode;
  children: ReactNode;
}) {
  const open = useSearchParams().get("drug") === drug;
  const { set } = useTableParams();
  return (
    <Sheet open={open} onOpenChange={(next) => !next && set({ drug: null })}>
      <SheetContent
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
        // The URL opens the sheet, so it doesn't know which count to give the focus back to.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          document.querySelector<HTMLElement>(`[data-drug="${CSS.escape(drug)}"]`)?.focus({ preventScroll: true });
        }}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle className="flex items-center gap-2">
            {medClass && <ClassSwatch medClass={medClass} className="size-2.5" />}
            {name}
          </SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
