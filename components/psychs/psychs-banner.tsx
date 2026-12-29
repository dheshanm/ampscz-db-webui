import { Table2 } from "lucide-react";
import { TabBanner } from "@/components/tab-banner";
import { routes, type Scope } from "@/lib/routes";

/** On the PSYCHS forms across visits: leads to the tab that sums them up. */
export function PsychsBanner({ subjectId, scope }: { subjectId: string; scope: Scope }) {
  return (
    <TabBanner
      href={routes.psychs(subjectId, scope)}
      action={
        <>
          <Table2 /> Open PSYCHS
        </>
      }
    >
      The <span className="font-medium text-foreground">PSYCHS</span> tab shows this subject’s status, total scores and symptoms
      by visit, over both forms.
    </TabBanner>
  );
}
