import { TriangleAlert } from "lucide-react";
import Link from "@/components/nav/app-link";
import { getFormFields } from "@/lib/dictionary";
import type { FieldDef } from "@/lib/display";
import { isDateVariable } from "@/lib/explore-analysis";
import type { Coverage as CoverageCounts } from "@/lib/queries/explore";
import { getFormVariableCounts } from "@/lib/queries/forms";
import { routes } from "@/lib/routes";

/**
 * How complete the variable is. A chart alone can't show that: some variables
 * exist in only one network, and its records then look like all records.
 */
export function Coverage({ coverage: c }: { coverage: CoverageCounts }) {
  if (c.records === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span>
        Recorded in <Count n={c.recorded} of={c.records} /> records of this form ({c.subjects.toLocaleString()} subjects)
      </span>
      {c.networks.length > 1 &&
        c.networks.map((n) =>
          n.recorded === 0 ? (
            <span key={n.network} className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <TriangleAlert className="size-3.5" />
              {n.network}: never recorded (0 of {n.records.toLocaleString()})
            </span>
          ) : (
            <span key={n.network}>
              {n.network}: <Count n={n.recorded} of={n.records} />
            </span>
          ),
        )}
    </div>
  );
}

function Count({ n, of }: { n: number; of: number }) {
  return (
    <span className="tabular-nums">
      <span className="font-medium text-foreground">{n.toLocaleString()}</span> of {of.toLocaleString()}
    </span>
  );
}

const MAX_LINKS = 5;
const MAX_LABEL = 40;

/** The form's other date variables: the first one found is often not the one that answers the question. */
export async function OtherDates({ field, params }: { field: FieldDef; params: Record<string, string | undefined> }) {
  const [fields, counts] = await Promise.all([getFormFields(field.form), getFormVariableCounts(field.form)]);
  // In form order: interview and entry dates come first.
  const dates = fields.filter((f) => f.name !== field.name && isDateVariable(f, []) && counts[f.name]);
  if (dates.length === 0) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground">
      Other dates in this form:
      {dates.slice(0, MAX_LINKS).map((f) => (
        <span key={f.name}>
          <Link
            href={routes.explore({ ...params, field: f.name })}
            title={f.label.length > MAX_LABEL ? f.label : f.name}
            className="text-foreground underline-offset-2 hover:underline"
          >
            {/* Long labels often differ only at the end; names are unique. */}
            {f.label && f.label.length <= MAX_LABEL ? f.label : <span className="font-mono">{f.name}</span>}
          </Link>{" "}
          <span className="tabular-nums">{counts[f.name].toLocaleString()}</span>
        </span>
      ))}
      {dates.length > MAX_LINKS && (
        <Link href={routes.explore({ form: field.form })} className="underline-offset-2 hover:underline">
          {dates.length - MAX_LINKS} more
        </Link>
      )}
    </div>
  );
}
