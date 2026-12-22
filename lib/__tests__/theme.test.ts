import { describe, expect, it } from "vitest";
import { isDark, parseTheme, THEME_KEY, THEME_SCRIPT } from "../theme";

/** Runs the inline script against stand-in browser globals; returns whether it chose dark. */
function runScript(getItem: (key: string) => string | null, systemDark: boolean): boolean | undefined {
  let dark: boolean | undefined;
  const document = {
    documentElement: {
      classList: {
        toggle: (name: string, on: boolean) => {
          if (name === "dark") dark = on;
        },
      },
    },
  };
  new Function("localStorage", "matchMedia", "document", THEME_SCRIPT)(
    { getItem },
    (query: string) => ({ matches: query === "(prefers-color-scheme: dark)" && systemDark }),
    document,
  );
  return dark;
}

describe("theme", () => {
  it("only recognises light and dark as saved choices", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    for (const raw of ["system", null, undefined, "", "blue"]) expect(parseTheme(raw)).toBeNull();
  });

  it("follows the system only when nothing is saved", () => {
    expect([isDark("light", true), isDark("light", false)]).toEqual([false, false]);
    expect([isDark("dark", true), isDark("dark", false)]).toEqual([true, true]);
    expect([isDark(null, true), isDark(null, false)]).toEqual([true, false]);
  });

  it("applies the same rule in the inline script", () => {
    for (const raw of ["light", "dark", "system", null, "blue"]) {
      for (const systemDark of [true, false]) {
        const chosen = runScript((key) => (key === THEME_KEY ? raw : null), systemDark);
        expect(chosen, `${raw}, system dark: ${systemDark}`).toBe(isDark(parseTheme(raw), systemDark));
      }
    }
  });

  it("falls back to the system when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    expect(runScript(blocked, true)).toBe(true);
    expect(runScript(blocked, false)).toBe(false);
  });
});
