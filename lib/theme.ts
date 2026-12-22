/** Colour theme choice, kept in localStorage and applied as a `dark` class on <html>. */

export type Theme = "light" | "dark";

export const THEME_KEY = "theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** The saved choice, or null if there is none (or it isn't recognised). */
export function parseTheme(raw: string | null | undefined): Theme | null {
  return raw === "light" || raw === "dark" ? raw : null;
}

/** Until someone chooses, the operating system decides. */
export function isDark(saved: Theme | null, systemDark: boolean): boolean {
  return saved ? saved === "dark" : systemDark;
}

/**
 * Runs in <head> before the first paint, so the page never flashes the wrong
 * theme. Same rule as `isDark(parseTheme(...))`; the tests hold them together.
 * Reading a cookie on the server instead would stop every route from prerendering.
 */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&matchMedia(${JSON.stringify(DARK_QUERY)}).matches))})()`;
