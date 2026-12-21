import { ArrowLeftRight, Grid3x3 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FormRenderer } from "@/components/form-view/form-renderer";
import { type FormItem, FormSidebar } from "@/components/form-view/form-sidebar";
import { type TimepointItem, TimepointBar } from "@/components/form-view/timepoint-bar";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { SubjectHeader, subjectNavBindings } from "@/components/subject/subject-header";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { type BranchResult, evaluateBranching } from "@/lib/branching";
import { getDictionaryFormOrder, getFormFields } from "@/lib/dictionary";
import { eventLabel, parseEvent } from "@/lib/events";
import { humanize } from "@/lib/format";
import { getFormRecord, getSubjectValues } from "@/lib/queries/forms";
import { getSubjectRecords } from "@/lib/queries/subjects";
import { pickScope, routes } from "@/lib/routes";
import { statusKey } from "@/lib/status";

type Props = PageProps<"/subjects/[subjectId]/[event]/[form]">;

export default function FormPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <FormContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function FormContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { subjectId, event, form } = await params;
  const scope = pickScope(await searchParams);
  const hrefFor = (id: string) => routes.form(id, event, form, scope);

  const [records, record, fields, formOrder, subjectBindings, values] = await Promise.all([
    getSubjectRecords(subjectId),
    getFormRecord(subjectId, event, form),
    getFormFields(form),
    getDictionaryFormOrder(),
    subjectNavBindings(subjectId, scope, hrefFor),
    getSubjectValues(subjectId),
  ]);

  // Evaluate branching logic on the server; only the small result map goes to the client.
  const branching: Record<string, BranchResult> = {};
  for (const f of fields) if (f.branching) branching[f.name] = evaluateBranching(f.branching, { event, values });

  const cellByKey = new Map(records.cells.map((c) => [`${c.form}|${c.event}`, c]));
  const statusOf = (f: string, e: string) => statusKey(records.statuses[e]?.[f], cellByKey.has(`${f}|${e}`));

  // Timepoints: all of the subject's events; the current form's status at each.
  const timepoints: TimepointItem[] = records.events.map((e) => ({
    event: e,
    href: routes.form(subjectId, e, form, scope),
    status: statusOf(form, e),
  }));
  const withForm = timepoints.filter((t) => t.status !== "none").map((t) => t.event);
  const idx = withForm.indexOf(event);
  const prevEvent = idx > 0 ? withForm[idx - 1] : null;
  const nextEvent = idx >= 0 && idx < withForm.length - 1 ? withForm[idx + 1] : null;

  // Forms at this event, in dictionary order.
  const rank = new Map(formOrder.map((f, i) => [f, i]));
  const formsHere = new Set([
    ...records.cells.filter((c) => c.event === event).map((c) => c.form),
    ...Object.keys(records.statuses[event] ?? {}),
  ]);
  const formItems: FormItem[] = [...formsHere]
    .sort((a, b) => (rank.get(a) ?? 1e6) - (rank.get(b) ?? 1e6) || a.localeCompare(b))
    .map((f) => ({
      form: f,
      href: routes.form(subjectId, event, f, scope),
      status: statusOf(f, event),
      percent: cellByKey.get(`${f}|${event}`)?.percent ?? null,
      hasData: cellByKey.has(`${f}|${event}`),
    }));

  const bindings = {
    ...subjectBindings,
    "[": prevEvent ? routes.form(subjectId, prevEvent, form, scope) : null,
    "]": nextEvent ? routes.form(subjectId, nextEvent, form, scope) : null,
    g: routes.subject(subjectId, scope),
    l: routes.longitudinal(subjectId, form, scope),
  };
  const { cohort } = parseEvent(event);

  return (
    <>
      <SubjectHeader subjectId={subjectId} scope={scope} hrefFor={hrefFor} activeView="records">
        <TimepointBar items={timepoints} current={event} />
      </SubjectHeader>
      <KeyboardNav bindings={bindings} />

      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <FormSidebar items={formItems} current={form} eventTitle={eventLabel(event)} />

        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <h1 className="text-xl font-semibold">{humanize(form)}</h1>
              <p className="text-sm text-muted-foreground">
                <code>{form}</code> · {eventLabel(event)}
                {cohort ? ` (${cohort})` : ""} ·{" "}
                {record
                  ? `${record.nWithData}${record.total ? ` / ${record.total}` : ""} variables with data${
                      record.percent != null ? ` (${Math.round(record.percent)}%)` : ""
                    }`
                  : "no record"}
                {record && ` · source ${record.sourceMdate.slice(0, 10)}`}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden xl:inline">
                <Kbd>[</Kbd> <Kbd>]</Kbd> timepoint · <Kbd>j</Kbd> <Kbd>k</Kbd> subject
              </span>
              <Button variant="outline" size="sm" asChild>
                <Link href={routes.longitudinal(subjectId, form, scope)} title="Longitudinal view (l)">
                  <ArrowLeftRight /> Longitudinal
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href={routes.subject(subjectId, scope)} title="Record status grid (g)">
                  <Grid3x3 /> Grid
                </Link>
              </Button>
            </div>
          </div>

          {record ? (
            <FormRenderer form={form} fields={fields} data={record.data} branching={branching} />
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No <code>{form}</code> data for {subjectId} at {eventLabel(event)}.
              {records.statuses[event]?.[form] !== undefined &&
                ` The form status is recorded (${form}_complete = ${records.statuses[event][form]}), but no form data was imported.`}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function FormSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-7 w-full" />
      <div className="grid gap-6 lg:grid-cols-[15rem_1fr]">
        <Skeleton className="h-96" />
        <Skeleton className="h-[70vh]" />
      </div>
    </div>
  );
}
