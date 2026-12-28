/**
 * Value formatting. The pipeline stores dates/times as ISO strings
 * (`import_jsons.py` parses "%Y-%m-%d", "%H:%M", "%Y-%m-%d %H:%M" into datetimes
 * and writes `.isoformat()`), so times come back as "1900-01-01T13:45:00".
 */

// RPMS-imported values may carry fractional seconds and a UTC offset ("…T00:00:00+00:00").
const ISO_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

export function formatValue(value: unknown, validation?: string | null): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") {
    const m = ISO_RE.exec(value);
    if (m) {
      const [, date, time] = m;
      if (validation === "time" || date === "1900-01-01") return time;
      if (validation?.startsWith("date_") || time === "00:00") return date;
      return `${date} ${time}`;
    }
    return value;
  }
  if (typeof value === "number") return String(value);
  return JSON.stringify(value);
}

/**
 * When someone wrote something, in the reader's time zone: "2026-12-28 15:24". Only in the browser,
 * after hydration: the server would use its own zone.
 */
export const fmtLocalTime = (iso: string) => new Date(iso).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });

/** "perceived_stress_scale" -> "Perceived Stress Scale" */
export function humanize(name: string): string {
  return name
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

/** Dictionary labels have HTML tags stripped by the pipeline, but entities can remain. */
export function cleanLabel(label: string | null | undefined): string {
  if (!label) return "";
  return label.replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e).trim();
}

/** Doses and the like. They can be small (0.125 mg): up to 4 decimals. */
export const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(4).replace(/\.?0+$/, ""));

/**
 * Dose per day: two decimals, so that a prescribed and a taken dose (1.33 and
 * 1.27) don't look the same. A small one must not show as 0.
 */
export const fmtDayDose = (n: number) =>
  n.toLocaleString("en-US", n !== 0 && Math.abs(n) < 0.1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 });

/** Cumulative dose, or days. */
export const fmtTotal = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function isNumeric(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
