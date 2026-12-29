import { ArrowLeftRight, Grid3x3 } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { FormRenderer } from "@/components/form-view/form-renderer";
import { type FormItem, FormSidebar } from "@/components/form-view/form-sidebar";
import { FormWidget } from "@/components/form-view/form-widget";
import { type TimepointItem, TimepointBar } from "@/components/form-view/timepoint-bar";
import { TimelineBanner } from "@/components/medications/timeline-banner";
import Link from "@/components/nav/app-link";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Reveal } from "@/components/reveal";
import { FormSkeleton } from "@/components/skeletons";
import { SubjectTabs } from "@/components/subject/subject-header";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { type BranchResult, evaluateBranching } from "@/lib/branching";
import { findField, getDictionaryFormOrder, getFormFields, getLinkedField, getReferencedFields } from "@/lib/dictionary";
import { eventLabel, parseEvent } from "@/lib/events";
import { humanize } from "@/lib/format";
import { timelineLinks } from "@/lib/medication-links";
import { isMedicationForm } from "@/lib/medications";
import { refKey, refsIn, resolveRefs } from "@/lib/piping";
import { getFormRecord, getSubjectValues } from "@/lib/queries/forms";
import { getSubjectMedications } from "@/lib/queries/medications";
import { getSubjectRecords } from "@/lib/queries/subjects";
import { pickField, pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";
import { statusKey } from "@/lib/status";

type Props = PageProps<"/subjects/[subjectId]/[event]/[form]">;

export default function FormPage({ params, searchParams }: Props) {
  return (
    <Reveal fallback={<FormSkeleton />}>
      <FormContent params={params} searchParams={searchParams} />
    </Reveal>
  );
}

async function FormContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await requireUser();
  const { subjectId, event, form } = await params;
  const query = await searchParams;
  const scope = pickScope(query);
  const wanted = pickField(query);
  const [fields, { field: wantedField, carried }] = await Promise.all([getFormFields(form), getLinkedField(form, wanted)]);

  // `/subjects/<id>/<event>/<variable>`: go to the variable's form.
  if (fields.length === 0) {
    const target = await findField(form);
    if (target) redirect(routes.form(subjectId, event, target.form, scope, target.name));
  }

  const [records, record, referenced, formOrder, values, meds] = await Promise.all([
    getSubjectRecords(subjectId),
    getFormRecord(subjectId, event, form),
    getReferencedFields(form),
    getDictionaryFormOrder(),
    getSubjectValues(subjectId),
    isMedicationForm(form) ? getSubjectMedications(subjectId) : [],
  ]);

  // Records also hold variables that aren't in the dictionary ("Other variables").
  const linked = carried && (wantedField || (record && carried in record.data)) ? carried : null;

  // Evaluate branching logic on the server; only the small result map goes to the client.
  const branching: Record<string, BranchResult> = {};
  for (const f of fields) if (f.branching) branching[f.name] = evaluateBranching(f.branching, { event, values });

  const cellByKey = new Map(records.cells.map((c) => [`${c.form}|${c.event}`, c]));

  // Same for the variables that labels and logic refer to: they can be in other forms and events.
  const refs = resolveRefs(
    [
      ...fields.flatMap((f) => [...refsIn(f.label), ...refsIn(f.sectionHeader)].map(refKey)),
      ...Object.values(branching).flatMap((b) => b.reads),
    ],
    {
      event,
      values,
      fields: new Map(referenced.map((f) => [f.name, f])),
      hrefFor: (f, e) => (cellByKey.has(`${f.form}|${e}`) ? routes.form(subjectId, e, f.form, scope, f.name) : null),
    },
  );
  const statusOf = (f: string, e: string) => statusKey(records.statuses[e]?.[f], cellByKey.has(`${f}|${e}`));

  // Timepoints: all of the subject's events; the current form's status at each.
  const timepoints: TimepointItem[] = records.events.map((e) => ({
    event: e,
    href: routes.form(subjectId, e, form, scope, carried),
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
    "[": prevEvent ? routes.form(subjectId, prevEvent, form, scope, carried) : null,
    "]": nextEvent ? routes.form(subjectId, nextEvent, form, scope, carried) : null,
    g: routes.subject(subjectId, scope),
    l: routes.longitudinal(subjectId, form, scope),
  };
  const { cohort } = parseEvent(event);

  return (
    <>
      <SubjectTabs subjectId={subjectId} scope={scope} activeView="records">
        <TimepointBar items={timepoints} current={event} />
      </SubjectTabs>
      <KeyboardNav bindings={bindings} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <FormSidebar items={formItems} current={form} eventTitle={eventLabel(event)} />

        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold">{humanize(form)}</h1>
              <p className="text-sm text-muted-foreground">
                <code className="break-all">{form}</code> · {eventLabel(event)}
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

          {meds.length > 0 && <TimelineBanner subjectId={subjectId} scope={scope} />}

          {record && <FormWidget form={form} subjectId={subjectId} event={event} scope={scope} values={values} />}

          {wanted && !linked && (
            <Notice>
              {wantedField ? (
                <>
                  <code>{wantedField.name}</code> is in another form:{" "}
                  <Link
                    href={routes.form(subjectId, event, wantedField.form, scope, wantedField.name)}
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    {humanize(wantedField.form)}
                  </Link>
                </>
              ) : (
                <>
                  No variable <code>{wanted}</code> in the data dictionary or this record.
                </>
              )}
            </Notice>
          )}

          {record ? (
            <FormRenderer
              form={form}
              event={event}
              fields={fields}
              data={record.data}
              branching={branching}
              refs={refs}
              linked={linked}
              scope={scope}
              timeline={timelineLinks(meds, form, subjectId, scope)}
            />
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No <code>{form}</code> data for {subjectId} at {eventLabel(event)}.
              {records.statuses[event]?.[form] !== undefined &&
                ` The form status is recorded (${form}_complete = ${records.statuses[event][form]}), but no form data was imported.`}
              <RecordedAt
                events={records.events.filter((e) => cellByKey.has(`${form}|${e}`))}
                hrefFor={(e) => routes.form(subjectId, e, form, scope, carried)}
              />
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/** A link can name a timepoint where the form isn't collected: say where it is. */
function RecordedAt({ events, hrefFor }: { events: string[]; hrefFor: (event: string) => string }) {
  if (events.length === 0) return null;
  return (
    <p className="mt-2">
      Recorded at:{" "}
      {events.map((e, i) => (
        <span key={e}>
          {i > 0 && ", "}
          <Link href={hrefFor(e)} className="font-medium text-foreground underline underline-offset-4">
            {eventLabel(e)}
          </Link>
        </span>
      ))}
    </p>
  );
}
