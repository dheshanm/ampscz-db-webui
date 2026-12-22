import Link from "@/components/nav/app-link";
import { StatusDot } from "@/components/subject/record-grid";
import { humanize } from "@/lib/format";
import { type StatusKey } from "@/lib/status";
import { cn } from "@/lib/utils";

export interface FormItem {
  form: string;
  href: string;
  status: StatusKey;
  percent: number | null;
  hasData: boolean;
}

/** Forms recorded at the current event: REDCap's left-hand instrument list. */
export function FormSidebar({ items, current, eventTitle }: { items: FormItem[]; current: string; eventTitle: string }) {
  return (
    <aside className="lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto">
      <div className="mb-1 px-2 text-xs font-medium text-muted-foreground">
        {eventTitle}: {items.length} forms
      </div>
      <ul className="space-y-0.5">
        {items.map((it) => (
          <li key={it.form}>
            <Link
              href={it.href}
              prefetch
              className={cn(
                "flex items-center gap-2 rounded-md px-2 py-1 text-sm",
                it.form === current ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <StatusDot status={it.status} />
              <span className="min-w-0 flex-1 truncate" title={it.form}>
                {humanize(it.form)}
              </span>
              {it.hasData ? (
                it.percent != null && (
                  <span className="font-mono text-[10px] tabular-nums opacity-70">{Math.round(it.percent)}%</span>
                )
              ) : (
                <span className="font-mono text-[10px] opacity-70" title="Status recorded, no form data imported">
                  ∅
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
