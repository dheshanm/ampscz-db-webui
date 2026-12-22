import Link from "@/components/nav/app-link";
import { eventShortLabel, parseEvent } from "@/lib/events";
import { humanize } from "@/lib/format";
import type { SubjectRecords } from "@/lib/queries/subjects";
import { routes, type Scope } from "@/lib/routes";
import { STATUS_META, type StatusKey, statusKey } from "@/lib/status";
import { cn } from "@/lib/utils";

/**
 * REDCap "Record Status Dashboard" for one subject: forms × events.
 * Uses native `title` tooltips: a subject can have >1,000 cells.
 */
export function RecordGrid({
  subjectId,
  records,
  formOrder,
  scope,
}: {
  subjectId: string;
  records: SubjectRecords;
  formOrder: string[];
  scope: Scope;
}) {
  const cellByKey = new Map(records.cells.map((c) => [`${c.form}|${c.event}`, c]));
  const formsInData = new Set(records.cells.map((c) => c.form));
  for (const byForm of Object.values(records.statuses)) for (const f of Object.keys(byForm)) formsInData.add(f);

  const rank = new Map(formOrder.map((f, i) => [f, i]));
  const forms = [...formsInData].sort(
    (a, b) => (rank.get(a) ?? 1e6) - (rank.get(b) ?? 1e6) || a.localeCompare(b),
  );

  return (
    <div className="space-y-3">
      <Legend />
      <div className="overflow-auto rounded-lg border">
        <table className="border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-10 bg-background">
            <tr>
              <th className="sticky left-0 z-20 border-b bg-background px-3 py-2 text-left font-medium">Form</th>
              {records.events.map((e) => (
                <th key={e} className="border-b px-1 py-2 text-center font-medium whitespace-nowrap" title={e}>
                  <div>{eventShortLabel(e)}</div>
                  <div className="text-[10px] font-normal text-muted-foreground">{parseEvent(e).cohort ?? ""}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {forms.map((form) => (
              <tr key={form} className="group">
                <th className="sticky left-0 z-10 border-b bg-background px-3 py-1 text-left font-normal whitespace-nowrap group-hover:bg-muted">
                  <Link
                    href={routes.longitudinal(subjectId, form, scope)}
                    className="hover:underline"
                    title={`${form}: open longitudinal view`}
                  >
                    {humanize(form)}
                  </Link>
                </th>
                {records.events.map((event) => {
                  const cell = cellByKey.get(`${form}|${event}`);
                  const status = records.statuses[event]?.[form];
                  const key = statusKey(status, !!cell);
                  if (key === "none") return <td key={event} className="border-b group-hover:bg-muted/50" />;
                  const pct = cell?.percent;
                  return (
                    <td key={event} className="border-b p-0.5 group-hover:bg-muted/50">
                      <Link
                        href={routes.form(subjectId, event, form, scope)}
                        className={cn(
                          "flex h-6 min-w-9 items-center justify-center rounded-sm font-mono text-[10px] tabular-nums transition-colors",
                          STATUS_META[key].cell,
                          !cell && "opacity-45",
                        )}
                        title={[
                          `${form} @ ${event}`,
                          STATUS_META[key].label,
                          cell ? `${cell.nWithData}${cell.total ? ` / ${cell.total}` : ""} variables with data` : "no form data",
                        ].join("\n")}
                      >
                        {pct != null ? Math.round(pct) : cell ? "•" : "∅"}
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function StatusDot({ status, className }: { status: StatusKey; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", STATUS_META[status].dot, className)} />;
}

function Legend() {
  const keys: StatusKey[] = ["complete", "unverified", "incomplete", "data"];
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
      {keys.map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <StatusDot status={k} className="size-2.5 rounded-sm" />
          {STATUS_META[k].label}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="font-mono">∅</span> status recorded, no form data imported
      </span>
      <span>Cell number = % of variables with data. Form name opens the longitudinal view.</span>
    </div>
  );
}
