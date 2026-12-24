"use client";

import { useSearchParams } from "next/navigation";
import Link from "@/components/nav/app-link";

/** Number of subjects taking a drug. Opens the list of them, see SubjectsSheet. */
export function SubjectCount({ id, name, n }: { id: string; name: string; n: number }) {
  const sp = useSearchParams();
  if (n === 0) return <span className="text-muted-foreground/60">0</span>;
  const next = new URLSearchParams(sp.toString());
  next.set("drug", id);
  return (
    <Link
      href={`/equivalents?${next}`}
      // Like the filters: no history entry of its own, and a request only once it is wanted.
      replace
      scroll={false}
      prefetch={false}
      data-drug={id}
      aria-label={`${n.toLocaleString("en-US")} ${n === 1 ? "subject" : "subjects"} with ${name}: show the list`}
      onClick={(e) => e.stopPropagation()}
      className="rounded-sm underline decoration-muted-foreground/40 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {n.toLocaleString("en-US")}
    </Link>
  );
}
