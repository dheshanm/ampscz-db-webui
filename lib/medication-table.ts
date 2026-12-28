/**
 * Columns of the medication table (pure; no DOM): what each sorts by, and which fit in a given width.
 */
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/react-table";
import { hasWord } from "./match-text";
import { dateText, doseText, medUseLabel, rowName } from "./medication-text";
import {
  type CleanDate,
  cleanNumber,
  fieldStates,
  indicationText,
  isIntermittent,
  isNoMeds,
  medStatus,
  type TimelineRow,
} from "./medications";

/** Only what is used, so that the rest of the library stays out of the bundle. */
export const medTableFeatures = tableFeatures({
  columnVisibilityFeature,
  // The search is a global filter, which builds on the column filters.
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});

/* ------------------------------------------------------------------ sorting */

export type MedColumnKey = "name" | "class" | "indication" | "dose" | "compliance" | "start" | "end" | "duration" | "status";

/** null = missing. */
const SORT_VALUES: Record<MedColumnKey, (r: TimelineRow) => string | number | null> = {
  name: (r) => r.med.medName || null,
  class: (r) => r.med.medClass || null,
  indication: (r) => indicationText(r.med),
  dose: (r) => cleanNumber(r.med.dosage),
  compliance: (r) => cleanNumber(r.med.compliance),
  start: (r) => (r.fromStart ? "0000-01-01" : r.start.date),
  end: (r) => r.end.date,
  duration: (r) => r.med.durationDays,
  status: (r) => {
    const s = medStatus(r);
    return s === "—" ? null : s;
  },
};

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const compare = (a: unknown, b: unknown) =>
  typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));

const helper = createColumnHelper<typeof medTableFeatures, TimelineRow>();

const KEYS = Object.keys(SORT_VALUES) as MedColumnKey[];

/** Missing values go last in both directions; ties keep the incoming order. */
export const medTableColumns = helper.columns(
  KEYS.map((key) =>
    helper.accessor((r) => SORT_VALUES[key](r) ?? undefined, {
      id: key,
      sortFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)),
      sortUndefined: "last",
      sortDescFirst: false,
    }),
  ),
);

/* ------------------------------------------------------------------ search */

/**
 * What the cells of a row say, for the columns that a search looks in. Must be the same as in the
 * table, or a row could be found without anything marked in it. Compliance and duration are left
 * out: their numbers would match a search for a dose.
 */
export function cellTexts(
  r: TimelineRow,
  consent: string | null,
  useLabels: Record<string, string>,
): Partial<Record<MedColumnKey, string>> {
  const date = (d: CleanDate) => (d.date ? dateText(d, consent) : "unknown");
  const texts = {
    name: rowName(r),
    class: r.med.medClass,
    start: r.fromStart ? "from the start" : date(r.start),
    end: date(r.end),
    status: medStatus(r),
  };
  if (isNoMeds(r)) return texts;
  const frequency = isIntermittent(r.med) && fieldStates(r.med).frequency === "known" ? `× ${r.med.frequencyPerMonth}/mo` : "";
  return {
    ...texts,
    indication: indicationText(r.med) ?? "",
    dose: [doseText(r), frequency, medUseLabel(r, useLabels) ?? "use missing"].join(" "),
  };
}

/** Every word is somewhere in the texts. */
export const matchesSearch = (texts: string[], words: string[]) => words.every((w) => texts.some((t) => hasWord(t, w)));

/** End of an entry as shown while its status is hidden: without that, it would read as the day it was stopped. */
export const ongoingUntil = (r: TimelineRow, statusShown: boolean) => !statusShown && r.ongoing && r.end.date !== null;

/** A word was only found in what the table doesn't show at the moment. */
export function foundInHidden(
  r: TimelineRow,
  texts: Partial<Record<MedColumnKey, string>>,
  shown: Record<MedColumnKey, boolean>,
  words: string[],
): boolean {
  const seen = KEYS.filter((k) => shown[k]).map((k) =>
    k === "end" && ongoingUntil(r, shown.status) ? `${r.end.date} ongoing` : (texts[k] ?? ""),
  );
  return words.length > 0 && !matchesSearch(seen, words);
}

/* ------------------------------------------------------------------ columns that fit */

interface MedColumn {
  label: string;
  /** Room it needs for its longest usual value on one line, in px, with the space to the next column. */
  width: number;
}

export const MED_COLUMNS: Record<MedColumnKey, MedColumn> = {
  /** With the info icon beside it. */
  name: { label: "Medication", width: 246 },
  class: { label: "Class", width: 168 },
  indication: { label: "Indication", width: 172 },
  dose: { label: "Dose / use", width: 184 },
  compliance: { label: "Compliance", width: 95 },
  start: { label: "Start", width: 148 },
  end: { label: "End", width: 148 },
  duration: { label: "Duration", width: 76 },
  status: { label: "Status", width: 60 },
};

/** Can be hidden by the user: a row without its name would say nothing. */
export const OPTIONAL_COLUMNS = KEYS.filter((k) => k !== "name");

/** Left out when there is no room, in this order. */
const DROP_ORDER: MedColumnKey[] = ["duration", "status", "compliance", "class", "indication"];

/** Columns the user has shown or hidden. The others depend on the width. */
export type ColumnChoice = Partial<Record<MedColumnKey, boolean>>;

/** Which columns to show in `width` px. A column chosen by the user is shown even when it doesn't fit. */
export function visibleColumns(width: number, choice: ColumnChoice): Record<MedColumnKey, boolean> {
  const shown = Object.fromEntries(KEYS.map((k) => [k, k === "name" || choice[k] !== false])) as Record<MedColumnKey, boolean>;
  const needed = () => KEYS.reduce((sum, k) => sum + (shown[k] ? MED_COLUMNS[k].width : 0), 0);
  for (const k of DROP_ORDER) {
    if (needed() <= width) break;
    if (choice[k] === undefined) shown[k] = false;
  }
  return shown;
}

/** Reads a saved choice. Anything that isn't one is ignored: it can be from another version of the app. */
export function parseColumnChoice(raw: string | null): ColumnChoice {
  try {
    const saved: unknown = JSON.parse(raw ?? "null");
    if (typeof saved !== "object" || saved === null) return {};
    return Object.fromEntries(
      Object.entries(saved).filter(([k, v]) => (OPTIONAL_COLUMNS as string[]).includes(k) && typeof v === "boolean"),
    );
  } catch {
    return {};
  }
}
