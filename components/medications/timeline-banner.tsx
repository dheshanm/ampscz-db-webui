import { ChartGantt } from "lucide-react";
import { TabBanner } from "@/components/tab-banner";
import { routes, type Scope } from "@/lib/routes";

/** On the medication forms: leads to the tab that shows their entries. */
export function TimelineBanner({ subjectId, scope }: { subjectId: string; scope: Scope }) {
  return (
    <TabBanner
      href={routes.medications(subjectId, scope)}
      action={
        <>
          <ChartGantt /> Open timeline
        </>
      }
    >
      The <span className="font-medium text-foreground">Medications</span> tab shows all of this subject’s medications on a
      timeline, with doses and cumulative exposure.
    </TabBanner>
  );
}
