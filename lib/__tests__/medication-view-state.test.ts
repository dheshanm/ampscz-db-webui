import { describe, expect, it } from "vitest";
import { type MedicationViewState, parseViewState, withViewState } from "../medication-view-state";

const DEFAULTS: MedicationViewState = { from: null, to: null, full: false, view: null, table: "standard" };

describe("medication view state", () => {
  it("survives the way through the URL", () => {
    const state: MedicationViewState = {
      from: "2023-01-01",
      to: "2024-06-30",
      full: true,
      view: { start: "2022-01-01", end: "2025-01-01" },
      table: "leucht",
    };
    const query = withViewState("site=YA", state);
    expect(query).toBe("site=YA&from=2023-01-01&to=2024-06-30&full=1&view=2022-01-01..2025-01-01&eq=leucht");
    expect(parseViewState(query)).toEqual(state);
  });

  it("leaves defaults out and keeps other parameters", () => {
    expect(withViewState("", DEFAULTS)).toBe("");
    expect(withViewState("site=YA&to=2024-06-30&full=1&cohort=CHR", DEFAULTS)).toBe("site=YA&cohort=CHR");
    expect(parseViewState("site=YA")).toEqual(DEFAULTS);
  });

  it("ignores invalid values, each on its own", () => {
    expect(parseViewState("from=2024-02-31&to=yesterday&full=yes&view=2024-01-01&eq=x")).toEqual(DEFAULTS);
    expect(parseViewState("to=2024-13-01&from=0024-01-01")).toEqual(DEFAULTS);
    expect(parseViewState("view=2024-05-01..2024-01-01").view).toBeNull();
    expect(parseViewState("view=2024-01-01..2024-05-01..2024-06-01").view).toBeNull();
    expect(parseViewState("from=2024-02-31&to=2024-02-29")).toEqual({ ...DEFAULTS, to: "2024-02-29" });
  });
});
