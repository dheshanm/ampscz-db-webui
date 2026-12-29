/**
 * REDCap choice parsing and checkbox key handling.
 *
 * `select_choices_or_calculations` holds "1, Label | 2, Label" for radio /
 * dropdown / checkbox fields, but the *formula* for calc fields, so it is only
 * parsed for choice-type fields.
 */

import { formatValue } from "./format";

export interface Choice {
  code: string;
  label: string;
}

export const CHOICE_TYPES = new Set(["radio", "dropdown", "checkbox", "yesno", "truefalse"]);

export function isChoiceType(fieldType: string): boolean {
  return CHOICE_TYPES.has(fieldType);
}

export function parseChoices(raw: string | null | undefined, fieldType: string): Choice[] {
  if (fieldType === "yesno") {
    return [
      { code: "1", label: "Yes" },
      { code: "0", label: "No" },
    ];
  }
  if (fieldType === "truefalse") {
    return [
      { code: "1", label: "True" },
      { code: "0", label: "False" },
    ];
  }
  if (!raw || !isChoiceType(fieldType)) return [];

  return raw
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const comma = item.indexOf(",");
      if (comma === -1) return { code: item, label: item };
      return { code: item.slice(0, comma).trim(), label: item.slice(comma + 1).trim() };
    });
}

/**
 * REDCap exports a checkbox as one column per option: `<field>___<code>`, with
 * non-alphanumeric characters in the code replaced by "_" and lowercased.
 * e.g. code "-9" on chrdemo_gender_identity -> "chrdemo_gender_identity____9".
 */
export function checkboxKey(field: string, code: string): string {
  return `${field}___${code.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
}

export function checkboxPrefix(field: string): string {
  return `${field}___`;
}

/** Stored as 1 and 0; in some PRESCIENT forms (current_health_status …) as "True" and "False". */
export function isChecked(value: unknown): boolean {
  return value === 1 || value === "1" || value === true || value === "True";
}

/** Left empty, which isn't an answer. A missing-data code (-3, -9) is neither checked nor unchecked. */
export function isUnchecked(value: unknown): boolean {
  return [0, "0", false, "False", "", null, undefined].includes(value as string);
}

/**
 * The boxes of some checkbox fields, out of the values of a whole visit. ProNET's are not in the record of their form
 * but in the visit's `uncategorized` record.
 */
export function pickCheckboxes(data: Record<string, unknown>, fields: ReadonlySet<string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([k]) => k.includes("___") && fields.has(checkboxFieldName(k))));
}

type FormData = Record<string, unknown>;

/** Codes selected for a choice field in a record (checkbox can have many). */
export function selectedCodes(data: FormData, field: string, fieldType: string, choices: Choice[]): string[] {
  if (fieldType === "checkbox") {
    return choices.filter((c) => isChecked(data[checkboxKey(field, c.code)])).map((c) => c.code);
  }
  const v = data[field];
  return v === undefined || v === null || v === "" ? [] : [String(v)];
}

/** Every form_data key a field can own (checkbox fields own one key per option). */
export function keysForField(field: string, fieldType: string, choices: Choice[]): string[] {
  if (fieldType === "checkbox") return choices.map((c) => checkboxKey(field, c.code));
  return [field];
}

/**
 * Project-level REDCap missing-data codes. REDCap appends these as extra options
 * on every checkbox export (seen live: `___3`→-3, `____9`→-9, `___1901_01_01`…).
 */
export const MISSING_DATA_CODES = new Set(["-3", "-9", "1901-01-01", "1903-03-03", "1909-09-09"]);

/** Whether a stored value is a missing-data code. Dates are stored as timestamps ("1903-03-03T00:00:00"). */
export function isMissingCode(value: unknown): boolean {
  const text = formatValue(value).trim();
  return MISSING_DATA_CODES.has(/^\d{4}-\d{2}-\d{2} /.test(text) ? text.slice(0, 10) : text);
}

/** "chrdemo_race___3" (an exported column) -> "chrdemo_race". Other names are returned as they are. */
export function checkboxFieldName(column: string): string {
  const i = column.indexOf("___");
  return i > 0 ? column.slice(0, i) : column;
}

/** Best-effort inverse of checkboxKey's encoding, for keys not in the dictionary. */
export function decodeCheckboxSuffix(suffix: string): string {
  if (/^_\d+$/.test(suffix)) return `-${suffix.slice(1)}`;
  if (/^\d{4}_\d{2}_\d{2}$/.test(suffix)) return suffix.replace(/_/g, "-");
  return suffix;
}

export interface ExtraCheckboxOption {
  key: string;
  code: string;
  checked: boolean;
  missingCode: boolean;
}

/**
 * Checkbox keys present in the record but not produced by the dictionary's choices:
 * missing-data codes and options removed from the dictionary over time.
 */
export function extraCheckboxOptions(data: FormData, field: string, choices: Choice[]): ExtraCheckboxOption[] {
  const prefix = checkboxPrefix(field);
  const known = new Set(choices.map((c) => checkboxKey(field, c.code)));
  return Object.keys(data)
    .filter((k) => k.startsWith(prefix) && !known.has(k))
    .map((key) => {
      const code = decodeCheckboxSuffix(key.slice(prefix.length));
      return { key, code, checked: isChecked(data[key]), missingCode: MISSING_DATA_CODES.has(code) };
    });
}

export function choiceLabel(choices: Choice[], code: string): string | undefined {
  return choices.find((c) => c.code === code)?.label;
}
