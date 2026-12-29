import { Table2 } from "lucide-react";
import { TabBanner } from "@/components/tab-banner";
import { routes, type Scope } from "@/lib/routes";

/** On the SCID forms across visits: leads to the tab that sums them up. */
export function DiagnosesBanner({ subjectId, scope }: { subjectId: string; scope: Scope }) {
  return (
    <TabBanner
      href={routes.diagnoses(subjectId, scope)}
      action={
        <>
          <Table2 /> Open diagnoses
        </>
      }
    >
      The <span className="font-medium text-foreground">Diagnoses</span> tab shows the results of this subject’s SCID interviews
      by visit, with criteria and symptoms.
    </TabBanner>
  );
}
