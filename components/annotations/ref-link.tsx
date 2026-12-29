"use client";

import { AlertTriangle } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "@/components/nav/app-link";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import type { ThreadRef } from "@/lib/annotations/refs";
import { familyByKey } from "@/lib/medications";
import { keepMedicationView, pickScope, withoutScope, withScope } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { ClassSquare } from "../medications/class-square";
import { setPointedMed } from "./pointed";

/** Look of a mention, in the text box and in a note. */
export const MENTION = "rounded bg-muted px-1 py-px font-medium box-decoration-clone";

/** In a group, so that split() keeps it: every second part is a date. */
const DATE = /(\d{4}-\d{2}-\d{2})/;

const KINDS = { drug: "Medication", entry: "Medication entry", variable: "Variable" };

/**
 * Link to what a note refers to: a medication on the timeline, or a variable in its form. Pointing
 * at it shows what the data has now. `writtenOn`: the page of the note.
 */
export function RefLink({ to, writtenOn }: { to: ThreadRef; writtenOn: string }) {
  const family = familyByKey(to.family);
  const search = useSearchParams();
  const scope = pickScope(Object.fromEntries(search));
  const here = withoutScope(usePathname(), search.toString());
  // On the timeline, it stays as it is. From elsewhere, it opens as the author saw it.
  const path = to.key.kind === "variable" ? to.path : keepMedicationView(to.path, here, writtenOn);
  const [owner] = useState(() => ({}));
  // Without this, a note that disappears under the pointer would leave the timeline dimmed.
  useEffect(() => () => setPointedMed(owner, null), [owner]);
  return (
    <HoverCard
      openDelay={250}
      closeDelay={100}
      onOpenChange={(open) => setPointedMed(owner, open && to.key.kind !== "variable" ? to.key : null)}
    >
      <HoverCardTrigger asChild>
        <Link
          href={withScope(path, scope)}
          prefetch={false}
          className={cn(
            MENTION,
            "wrap-anywhere outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
            to.key.kind === "variable" && "font-mono text-xs",
          )}
        >
          {/* Or the square could be left behind at the end of a line. */}
          <span className="whitespace-nowrap">
            {family && <ClassSquare family={family} />}
            {to.inline && "@"}
          </span>
          {/* Dates would break at their hyphens. */}
          {to.label.split(DATE).map((part, i) =>
            i % 2 ? (
              <span key={i} className="whitespace-nowrap">
                {part}
              </span>
            ) : (
              part
            ),
          )}
          {to.problem && (
            <>
              <AlertTriangle className="mb-0.5 ml-1 inline size-3 text-amber-600 dark:text-amber-400" aria-hidden />
              <span className="sr-only"> (changed since)</span>
            </>
          )}
        </Link>
      </HoverCardTrigger>
      <HoverCardContent className="w-80 text-xs" collisionPadding={8}>
        <p className="text-muted-foreground">
          {KINDS[to.key.kind]}
          {family && ` · ${family.label}`}
        </p>
        <p className="mb-1.5 font-medium wrap-anywhere">{to.label}</p>
        {to.problem && (
          <p className="mb-1.5 text-amber-700 dark:text-amber-400">Changed since the note was written. {to.problem}</p>
        )}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
          {to.facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="text-muted-foreground tabular-nums">{f.label}</dt>
              <dd className="wrap-anywhere whitespace-pre-line tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
        {to.formPath && (
          <Link
            href={withScope(to.formPath, scope)}
            prefetch={false}
            className="mt-2 inline-block text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Open source form
          </Link>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
