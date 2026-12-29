import { useSearchParams } from "next/navigation";

/** What is open in the Diagnoses tab, kept in the URL so that it can be linked to. The server doesn't need it. */
export function useDiagnosesParams() {
  const sp = useSearchParams();
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    window.history.replaceState(null, "", window.location.pathname + (next.size > 0 ? `?${next}` : ""));
  };
  const open = new Set((sp.get("open") ?? "").split(",").filter(Boolean));
  return {
    /** Diagnoses whose criteria are shown. */
    open,
    toggle: (key: string) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      set("open", [...next].join(","));
    },
    allDiagnoses: sp.get("all") === "1",
    setAllDiagnoses: (all: boolean) => set("all", all ? "1" : null),
    allSymptoms: sp.get("symptoms") === "all",
    setAllSymptoms: (all: boolean) => set("symptoms", all ? "all" : null),
  };
}
