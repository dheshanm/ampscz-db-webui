import { ChevronLeft, ChevronRight } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { getSubject, getSubjectNeighbors } from "@/lib/queries/subjects";
import { routes, type Scope } from "@/lib/routes";
import { SUBJECT_VIEWS } from "@/lib/subject-views";
import { cn } from "@/lib/utils";

/**
 * Subject identity + prev/next within the current scope (site/network/cohort
 * from the URL). `hrefFor` decides where prev/next land (same event/form, etc.).
 */
export async function SubjectHeader({
  subjectId,
  scope,
  hrefFor,
  activeView,
  children,
}: {
  subjectId: string;
  scope: Scope;
  hrefFor: (id: string) => string;
  activeView?: string;
  children?: ReactNode;
}) {
  const [subject, nav] = await Promise.all([getSubject(subjectId), getSubjectNeighbors(subjectId, scope)]);
  if (!subject) notFound();
  const scopeLabel = [scope.network, scope.site, scope.cohort].filter(Boolean).join(" · ") || "all subjects";

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={routes.subject(subject.id, scope)} className="font-mono text-2xl font-semibold tracking-tight">
          {subject.id}
        </Link>
        <Badge variant="secondary">{subject.network}</Badge>
        <Badge variant="outline">
          {subject.siteId} · {subject.siteName}
        </Badge>
        {subject.cohort && <Badge variant={subject.cohort === "CHR" ? "default" : "outline"}>{subject.cohort}</Badge>}

        <div className="ml-auto flex items-center gap-1 text-sm text-muted-foreground">
          <span className="mr-2 hidden sm:inline">
            {nav.position > 0 ? `${nav.position} / ${nav.total}` : `not in scope`} in {scopeLabel}
          </span>
          <Button variant="outline" size="sm" asChild>
            {nav.prev ? (
              <Link href={hrefFor(nav.prev)} prefetch title="Previous subject (k)">
                <ChevronLeft /> <Kbd>k</Kbd>
              </Link>
            ) : (
              <span aria-disabled className="pointer-events-none opacity-50">
                <ChevronLeft /> <Kbd>k</Kbd>
              </span>
            )}
          </Button>
          <Button variant="outline" size="sm" asChild>
            {nav.next ? (
              <Link href={hrefFor(nav.next)} prefetch title="Next subject (j)">
                <Kbd>j</Kbd> <ChevronRight />
              </Link>
            ) : (
              <span aria-disabled className="pointer-events-none opacity-50">
                <Kbd>j</Kbd> <ChevronRight />
              </span>
            )}
          </Button>
        </div>
      </div>

      {SUBJECT_VIEWS.length > 1 && (
        <nav className="flex gap-1 border-b">
          {SUBJECT_VIEWS.map((v) => (
            <Link
              key={v.key}
              href={v.href(subject.id, scope)}
              prefetch={v.key === activeView ? "auto" : true}
              className={cn(
                "-mb-px border-b-2 px-3 py-1.5 text-sm",
                v.key === activeView
                  ? "border-primary font-medium"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {v.label}
            </Link>
          ))}
        </nav>
      )}
      {children}
    </div>
  );
}

export async function subjectNavBindings(subjectId: string, scope: Scope, hrefFor: (id: string) => string) {
  const nav = await getSubjectNeighbors(subjectId, scope);
  return { j: nav.next ? hrefFor(nav.next) : null, k: nav.prev ? hrefFor(nav.prev) : null };
}
