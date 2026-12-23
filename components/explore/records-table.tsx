import Link from "@/components/nav/app-link";
import type { FieldDef } from "@/lib/display";
import { eventLabel, parseEvent } from "@/lib/events";
import { barLabel } from "@/lib/explore-analysis";
import { formatStudyDay } from "@/lib/medications";
import { type ExploreFilter, getExploreRecords } from "@/lib/queries/explore";
import { routes } from "@/lib/routes";

/** The records behind a bar. Each one links to the variable in its form. */
export async function RecordsTable({
  field,
  filter,
  bar,
  group,
}: {
  field: FieldDef;
  filter: ExploreFilter;
  bar: string;
  group?: string;
}) {
  const result = await getExploreRecords(filter, bar, group);
  const label = result && barLabel(result.distribution, bar);
  if (!result || !label) {
    return <p className="p-3 pr-12 text-sm text-muted-foreground">The chart no longer has this bar.</p>;
  }
  const { total, records, distribution } = result;
  const groupLabels = new Map(distribution.groups.map((g) => [g.key, g.label]));
  const title = [label, group && (groupLabels.get(group) ?? group)].filter(Boolean).join(" · ");
  const showDay = records.some((r) => r.studyDay !== null);
  const showGroup = filter.split === "variable" && !group;

  return (
    <>
      <div className="px-3 py-2 pr-12 text-sm">
        <span className="font-medium">{title}</span>{" "}
        <span className="text-muted-foreground">
          {total.toLocaleString()} {total === 1 ? "record" : "records"}
          {total > records.length && `, first ${records.length} shown`}
        </span>
      </div>
      <div className="max-h-[28rem] overflow-auto border-t">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-1.5 font-medium">Subject</th>
              <th className="px-3 py-1.5 font-medium">Visit</th>
              <th className="px-3 py-1.5 font-medium">Cohort</th>
              <th className="px-3 py-1.5 font-medium">Site</th>
              <th className="px-3 py-1.5 font-medium">Value</th>
              {showDay && <th className="px-3 py-1.5 font-medium">Study day</th>}
              {showGroup && <th className="px-3 py-1.5 font-medium">Color</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {records.map((r) => (
              <tr key={`${r.subject}|${r.event}`} className="hover:bg-muted/40">
                <td className="px-3 py-1">
                  <Link
                    href={routes.form(r.subject, r.event, field.form, {}, field.name)}
                    prefetch={false}
                    className="font-mono underline-offset-2 hover:underline"
                  >
                    {r.subject}
                  </Link>
                </td>
                <td className="px-3 py-1">{eventLabel(r.event)}</td>
                <td className="px-3 py-1">{parseEvent(r.event).cohort}</td>
                <td className="px-3 py-1">
                  {r.site} <span className="text-muted-foreground">{r.network}</span>
                </td>
                <td className="max-w-md truncate px-3 py-1" title={r.value}>
                  {r.value}
                </td>
                {showDay && <td className="px-3 py-1">{r.studyDay !== null && formatStudyDay(r.studyDay)}</td>}
                {showGroup && <td className="px-3 py-1">{groupLabels.get(r.group)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {total === 0 && <p className="p-3 text-sm text-muted-foreground">No records in this bar with these filters.</p>}
      </div>
    </>
  );
}
