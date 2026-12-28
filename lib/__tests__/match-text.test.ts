import { describe, expect, it } from "vitest";
import { matchParts, searchWords } from "../match-text";

/** "sero[quel]": what is in brackets is marked. */
const marked = (text: string, query: string) =>
  matchParts(text, searchWords(query))
    .map((p) => (p.match ? `[${p.text}]` : p.text))
    .join("");

describe("matchParts", () => {
  it("marks every place, in any case", () => {
    expect(marked("Quetiapine/Seroquel", "QUE")).toBe("[Que]tiapine/Sero[que]l");
    expect(marked("lithium", "zinc")).toBe("lithium");
    expect(marked("lithium", "  ")).toBe("lithium");
    expect(marked("", "a")).toBe("");
  });

  it("marks several words, and overlaps as one", () => {
    expect(marked("25 mg daily", "daily 25")).toBe("[25] mg [daily]");
    expect(marked("Seroquel", "sero roque")).toBe("[Seroque]l");
    expect(marked("Seroquel", "sero quel")).toBe("[Seroquel]");
    expect(marked("Seroquel", "seroquel que")).toBe("[Seroquel]");
  });

  it("takes special characters literally", () => {
    expect(marked("12.5 mg (day 24)", "2.5 (day")).toBe("1[2.5] mg [(day] 24)");
    expect(marked("125 mg", "2.5")).toBe("125 mg");
    expect(marked("fluoxetine*", "*")).toBe("fluoxetine[*]");
  });

  it("finds the minus sign of a study day with a hyphen", () => {
    expect(marked("2022-08-01 (day −92)", "-92")).toBe("2022-08-01 (day [−92])");
    expect(marked("2022-08-01", "2022-08")).toBe("[2022-08]-01");
  });
});
