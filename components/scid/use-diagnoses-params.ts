import { useUrlState } from "@/components/subject/use-url-state";

/** What is open in the Diagnoses tab. */
export function useDiagnosesParams() {
  const url = useUrlState();
  return {
    /** Diagnoses whose criteria are shown. */
    open: url.setOf("open"),
    toggle: (key: string) => url.toggleIn("open", key),
    allDiagnoses: url.get("all") === "1",
    setAllDiagnoses: (all: boolean) => url.set("all", all ? "1" : null),
    allSymptoms: url.get("symptoms") === "all",
    setAllSymptoms: (all: boolean) => url.set("symptoms", all ? "all" : null),
  };
}
