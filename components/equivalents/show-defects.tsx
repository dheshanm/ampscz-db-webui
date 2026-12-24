"use client";

import { useTableParams } from "./use-table-params";

/** Narrows the table below to its defects. */
export function ShowDefects() {
  const { sp, set } = useTableParams();
  const on = sp.get("status") === "defect";
  return (
    <button
      type="button"
      onClick={() => set({ status: on ? null : "defect", taken: null, q: null })}
      className="underline underline-offset-2 hover:text-muted-foreground"
    >
      {on ? "Show all values" : "Show them"}
    </button>
  );
}
