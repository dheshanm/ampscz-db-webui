import { ChevronLeft, ChevronRight } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SubjectMarks } from "@/components/annotations/subject-marks";
import Link from "@/components/nav/app-link";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { GUEST } from "@/lib/annotations/users";
import { tryMarks, tryThread } from "@/lib/queries/annotations";
import { getSubject, getSubjectNeighbors } from "@/lib/queries/subjects";
import { routes, type Scope } from "@/lib/routes";
import { getViewer } from "@/lib/session";
import { SUBJECT_VIEWS } from "@/lib/subject-views";
import { cn } from "@/lib/utils";

/**
 * Subject identity + prev/next within the current scope (site/network/cohort
 * from the URL), for the app header. `hrefFor` decides where prev/next (also
 * the j / k keys) land: same event/form, etc.
 *
 * Details drop out as the header gets narrower; the ID, cohort and prev/next stay.
 */
export async function SubjectBar({
  subjectId,
  scope,
  hrefFor,
}: {
  subjectId: string;
  scope: Scope;
  hrefFor: (id: string) => string;
}) {
  const [subject, nav, marks, thread, viewer] = await Promise.all([
    getSubject(subjectId),
    getSubjectNeighbors(subjectId, scope),
    tryMarks(),
    tryThread(subjectId),
    getViewer(),
  ]);
  // The page itself says "not found" (SubjectTabs).
  if (!subject) return null;
  const scopeLabel = [scope.mark, scope.network, scope.site, scope.cohort].filter(Boolean).join(" · ") || "all subjects";
  const inList = nav.position > 0;
  const position = inList ? `${nav.position} / ${nav.total}` : "not in this list";
  const prev = nav.prev && hrefFor(nav.prev);
  const next = nav.next && hrefFor(nav.next);

  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      <KeyboardNav bindings={{ j: next, k: prev }} />
      <Link href={routes.subject(subject.id, scope)} className="font-mono text-base font-semibold tracking-tight">
        {subject.id}
      </Link>
      <Badge variant="secondary" className="hidden @min-[54rem]/header:inline-flex">
        {subject.network}
      </Badge>
      <Badge
        variant="outline"
        className="hidden @min-[54rem]/header:inline-flex"
        title={`${subject.siteId} · ${subject.siteName}`}
      >
        {subject.siteId}
        <span className="hidden max-w-40 truncate @min-[62rem]/header:inline">· {subject.siteName}</span>
      </Badge>
      {subject.cohort && <Badge variant={subject.cohort === "CHR" ? "default" : "outline"}>{subject.cohort}</Badge>}
      {marks && thread && (
        <SubjectMarks
          key={subject.id}
          subjectId={subject.id}
          flag={marks.flags[subject.id] ?? null}
          featured={marks.featured[subject.id] ?? null}
          thread={thread}
          viewerId={viewer.signInRequired ? (viewer.user?.id ?? null) : GUEST.id}
        />
      )}

      <div className="ml-auto flex items-center gap-1 text-sm text-muted-foreground">
        <span
          className="mr-2 hidden tabular-nums @min-[46rem]/header:inline"
          title={inList ? `${position} in ${scopeLabel}` : `Not in the list: ${scopeLabel}`}
        >
          {position}
          {inList && <span className="hidden @min-[72rem]/header:inline"> in {scopeLabel}</span>}
        </span>
        <Button variant="outline" size="sm" asChild>
          {prev ? (
            <Link href={prev} prefetch title="Previous subject (k)" aria-label="Previous subject">
              <ChevronLeft /> <KeyHint>k</KeyHint>
            </Link>
          ) : (
            <span aria-disabled className="pointer-events-none opacity-50">
              <ChevronLeft /> <KeyHint>k</KeyHint>
            </span>
          )}
        </Button>
        <Button variant="outline" size="sm" asChild>
          {next ? (
            <Link href={next} prefetch title="Next subject (j)" aria-label="Next subject">
              <KeyHint>j</KeyHint> <ChevronRight />
            </Link>
          ) : (
            <span aria-disabled className="pointer-events-none opacity-50">
              <KeyHint>j</KeyHint> <ChevronRight />
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}

function KeyHint({ children }: { children: string }) {
  return <Kbd className="hidden @min-[36rem]/header:inline-flex">{children}</Kbd>;
}

/** First line of every subject page: the tabs of SUBJECT_VIEWS. The subject itself is in the app header (SubjectBar). */
export async function SubjectTabs({
  subjectId,
  scope,
  activeView,
  children,
}: {
  subjectId: string;
  scope: Scope;
  activeView?: string;
  children?: ReactNode;
}) {
  const subject = await getSubject(subjectId);
  if (!subject) notFound();

  return (
    <div className="mb-4 space-y-3">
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
