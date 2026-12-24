import { describe, expect, it } from "vitest";
import { formatStatuses, parseStatuses, STATUS_ORDER } from "../equivalents-status";

describe("status filter in the URL", () => {
  it("ticks everything by default, and when nothing is recognised", () => {
    for (const raw of [null, undefined, "", "typo"]) expect(parseStatuses(raw)).toEqual(STATUS_ORDER);
  });

  it("keeps nothing ticked apart from the default", () => {
    expect(formatStatuses([])).toBe("none");
    expect(parseStatuses("none")).toEqual([]);
    expect(formatStatuses(STATUS_ORDER)).toBeNull();
  });

  it("reads back what it wrote, in the order of the buttons", () => {
    expect(formatStatuses(["verified", "defect"])).toBe("defect,verified");
    expect(parseStatuses("defect,verified")).toEqual(["defect", "verified"]);
  });
});
