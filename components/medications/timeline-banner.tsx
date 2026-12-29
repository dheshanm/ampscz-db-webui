import { ChartGantt } from "lucide-react";
import Link from "@/components/nav/app-link";
import { Button } from "@/components/ui/button";
import { routes, type Scope } from "@/lib/routes";

/** On the medication forms: leads to the tab that shows their entries. */
export function TimelineBanner({ subjectId, scope }: { subjectId: string; scope: Scope }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
      <p className="min-w-0 flex-1 basis-72 text-muted-foreground">
        The <span className="font-medium text-foreground">Medications</span> tab shows all of this subject’s medications on a
        timeline, with doses and cumulative exposure.
      </p>
      <Button variant="outline" size="sm" asChild>
        <Link href={routes.medications(subjectId, scope)}>
          <ChartGantt /> Open timeline
        </Link>
      </Button>
    </div>
  );
}
