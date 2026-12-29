import { Grid3x3 } from "lucide-react";
import { VariableNotes } from "@/components/annotations/variable-notes";
import { TimelineBanner } from "@/components/medications/timeline-banner";
import Link from "@/components/nav/app-link";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Reveal } from "@/components/reveal";
import { PsychsBanner } from "@/components/psychs/psychs-banner";
import { DiagnosesBanner } from "@/components/scid/diagnoses-banner";
import { LongitudinalSkeleton } from "@/components/skeletons";
import { SubjectTabs } from "@/components/subject/subject-header";
import { Button } from "@/components/ui/button";
import { getFormFields } from "@/lib/dictionary";
import { displayValue, fieldHasValue, type FieldDef } from "@/lib/display";
import { eventShortLabel, parseEvent } from "@/lib/events";
import { humanize } from "@/lib/format";
import { isMedicationForm } from "@/lib/medications";
import { isPsychsForm } from "@/lib/psychs/catalog";
import { getFormAcrossEvents } from "@/lib/queries/forms";
import { getSubjectMedications } from "@/lib/queries/medications";
import { pickScope, routes } from "@/lib/routes";
import { SCID_FORM } from "@/lib/scid/catalog";
import { SCHIZOTYPAL_FORM } from "@/lib/scid/schizotypal";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

type Props = PageProps<"/subjects/[subjectId]/longitudinal/[form]">;

export default function LongitudinalPage({ params, searchParams }: Props) {
  return (
    <Reveal fallback={<LongitudinalSkeleton />}>
      <LongitudinalContent params={params} searchParams={searchParams} />
    </Reveal>
  );
}

async function LongitudinalContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await requireUser();
  const { subjectId, form } = await params;
  const scope = pickScope(await searchParams);

  const [records, fields, meds] = await Promise.all([
    getFormAcrossEvents(subjectId, form),
    getFormFields(form),
    isMedicationForm(form) ? getSubjectMedications(subjectId) : [],
  ]);

  // Dictionary fields that have data at any event; fall back to raw keys for undocumented forms.
  const dataFields: FieldDef[] = fields.length
    ? fields.filter((f) => f.type !== "descriptive" && records.some((r) => fieldHasValue(f, r.data)))
    : [...new Set(records.flatMap((r) => Object.keys(r.data)))].sort().map((k) => ({
        name: k,
        form,
        sectionHeader: null,
        type: "text",
        label: "",
        choices: [],
        choicesRaw: null,
        note: null,
        validation: null,
        min: null,
        max: null,
        identifier: false,
        branching: null,
        matrixGroup: null,
      }));

  return (
    <>
      <SubjectTabs subjectId={subjectId} scope={scope} activeView="records" />
      <KeyboardNav bindings={{ g: routes.subject(subjectId, scope) }} />

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-xl font-semibold">{humanize(form)}: across timepoints</h1>
          <p className="text-sm text-muted-foreground">
            <code>{form}</code> · {records.length} timepoints · {dataFields.length} variables with data. Highlighted cells changed
            since the previous timepoint.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild className="ml-auto">
          <Link href={routes.subject(subjectId, scope)}>
            <Grid3x3 /> Grid
          </Link>
        </Button>
      </div>

      {meds.length > 0 && (
        <div className="mb-3">
          <TimelineBanner subjectId={subjectId} scope={scope} />
        </div>
      )}

      {records.length > 0 && (form === SCID_FORM || form === SCHIZOTYPAL_FORM) && (
        <div className="mb-3">
          <DiagnosesBanner subjectId={subjectId} scope={scope} />
        </div>
      )}

      {records.length > 0 && isPsychsForm(form) && (
        <div className="mb-3">
          <PsychsBanner subjectId={subjectId} scope={scope} />
        </div>
      )}

      {records.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No <code>{form}</code> records for {subjectId}.
        </div>
      ) : (
        <div className="overflow-auto rounded-lg border">
          <table className="border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-10 bg-background">
              <tr>
                <th className="sticky left-0 z-20 min-w-64 border-b bg-background px-3 py-2 text-left font-medium">Variable</th>
                {records.map((r) => (
                  <th key={r.event} className="border-b border-l px-2 py-2 text-left font-medium whitespace-nowrap">
                    <Link href={routes.form(subjectId, r.event, form, scope)} className="hover:underline" title={r.event}>
                      {eventShortLabel(r.event)}
                      {parseEvent(r.event).cohort === "HC" ? " HC" : ""}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataFields.map((f) => {
                let prev: string | null = null;
                return (
                  <tr key={f.name} className="group align-top">
                    <th className="sticky left-0 z-10 max-w-80 border-b bg-background px-3 py-1.5 text-left font-normal group-hover:bg-muted">
                      <div className="line-clamp-2" title={f.label}>
                        {f.label || f.name}
                      </div>
                      <Link
                        href={routes.explore({ field: f.name, mode: "trajectory", highlight: subjectId })}
                        className="font-mono text-[10px] text-muted-foreground hover:underline"
                        title="Explore this variable"
                      >
                        {f.name}
                      </Link>
                    </th>
                    {records.map((r) => {
                      const v = displayValue(f, r.data);
                      const changed = prev !== null && v !== "" && v !== prev;
                      if (v !== "") prev = v;
                      return (
                        <td
                          key={r.event}
                          className={cn(
                            "max-w-56 border-b border-l px-2 py-1.5 group-hover:bg-muted/50",
                            changed && "bg-amber-500/10",
                          )}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="line-clamp-3 min-w-0 break-words" title={v}>
                              {v || <span className="text-muted-foreground/40">·</span>}
                            </div>
                            <VariableNotes event={r.event} form={form} field={f.name} onlyCount />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
