import { ChartColumn } from "lucide-react";
import Link from "@/components/nav/app-link";
import { Reveal } from "@/components/reveal";
import { FormDetailSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { getFormFields } from "@/lib/dictionary";
import { eventLabel, parseEvent } from "@/lib/events";
import { humanize } from "@/lib/format";
import { getFormEventCounts } from "@/lib/queries/forms";
import { routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";

export default function FormDetailPage({ params }: PageProps<"/forms/[form]">) {
  return (
    <Reveal fallback={<FormDetailSkeleton />}>
      <FormDetail params={params} />
    </Reveal>
  );
}

async function FormDetail({ params }: Pick<PageProps<"/forms/[form]">, "params">) {
  await requireUser();
  const { form } = await params;
  const [fields, events] = await Promise.all([getFormFields(form), getFormEventCounts(form)]);
  const dataFields = fields.filter((f) => f.type !== "descriptive");
  const max = Math.max(1, ...events.map((e) => e.n));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{humanize(form)}</h1>
        <p className="text-sm text-muted-foreground">
          <code>{form}</code> · {dataFields.length} variables ({fields.length - dataFields.length} descriptive)
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-medium">Records per timepoint</h2>
        <div className="grid max-w-2xl gap-1">
          {events.map((e) => (
            <div key={e.event} className="grid grid-cols-[9rem_1fr_4rem] items-center gap-2 text-xs">
              <span className="truncate" title={e.event}>
                {eventLabel(e.event)} <span className="text-muted-foreground">{parseEvent(e.event).cohort}</span>
              </span>
              <div className="h-3 rounded-sm bg-muted">
                <div className="h-3 rounded-sm bg-primary/70" style={{ width: `${(e.n / max) * 100}%` }} />
              </div>
              <span className="text-right font-mono tabular-nums">{e.n.toLocaleString()}</span>
            </div>
          ))}
          {events.length === 0 && <p className="text-sm text-muted-foreground">No records.</p>}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium">Variables</h2>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Variable</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Label</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {dataFields.map((f) => (
                <tr key={f.name} className="align-top hover:bg-muted/40">
                  <td className="px-3 py-1.5 font-mono text-xs">{f.name}</td>
                  <td className="px-3 py-1.5">
                    <Badge variant="outline" className="font-normal">
                      {f.type}
                      {f.validation ? `:${f.validation}` : ""}
                    </Badge>
                    {f.choices.length > 0 && (
                      <span className="ml-1 text-xs text-muted-foreground">{f.choices.length} choices</span>
                    )}
                  </td>
                  <td className="max-w-xl px-3 py-1.5">
                    <div className="line-clamp-2">{f.label}</div>
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    <Link
                      href={routes.explore({ field: f.name })}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ChartColumn className="size-3.5" /> Explore
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
