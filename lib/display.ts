/** Pure helpers for laying out and displaying a form's fields against a record. */

import {
  type Choice,
  checkboxPrefix,
  choiceLabel,
  extraCheckboxOptions,
  isChoiceType,
  isUnchecked,
  keysForField,
  selectedCodes,
} from "./choices";
import { formatValue } from "./format";

/** Serializable subset of the dictionary Field used by client components. */
export interface FieldDef {
  name: string;
  form: string;
  sectionHeader: string | null;
  type: string;
  label: string;
  choices: Choice[];
  choicesRaw: string | null;
  note: string | null;
  validation: string | null;
  min: string | null;
  max: string | null;
  identifier: boolean;
  branching: string | null;
  matrixGroup: string | null;
}

type Data = Record<string, unknown>;

export type Block =
  | { kind: "section"; text: string; key: string }
  | { kind: "field"; field: FieldDef; key: string }
  | { kind: "matrix"; name: string; choices: Choice[]; fields: FieldDef[]; key: string };

/** Group dictionary fields into section headers, single fields and matrix groups. */
export function layoutBlocks(fields: FieldDef[]): Block[] {
  const blocks: Block[] = [];
  for (const f of fields) {
    if (f.sectionHeader) blocks.push({ kind: "section", text: f.sectionHeader, key: `s:${f.name}` });
    const last = blocks.at(-1);
    // REDCap matrices are radio or checkbox only.
    if (f.matrixGroup && (f.type === "radio" || f.type === "checkbox")) {
      if (last?.kind === "matrix" && last.name === f.matrixGroup) {
        last.fields.push(f);
      } else {
        blocks.push({ kind: "matrix", name: f.matrixGroup, choices: f.choices, fields: [f], key: `m:${f.name}` });
      }
      continue;
    }
    blocks.push({ kind: "field", field: f, key: `f:${f.name}` });
  }
  return blocks;
}

/**
 * Form text that works as a heading ("Medication 4"): short, and not a sentence.
 * Some forms have no section headers and use these instead. Only for emphasis and
 * navigation. Never derive a severity from the wording: "Interview date must be
 * at least …" is shown whenever that date is known, not when it is violated.
 */
export function isHeadingText(f: FieldDef): boolean {
  return f.type === "descriptive" && f.label !== "" && f.label.length <= 60 && !/[.?!:;[\]\n]/.test(f.label);
}

export function fieldHasValue(f: FieldDef, data: Data): boolean {
  if (f.type === "descriptive") return false;
  if (f.type === "checkbox") {
    const prefix = checkboxPrefix(f.name);
    return Object.keys(data).some((k) => k.startsWith(prefix) && !isUnchecked(data[k]));
  }
  const v = data[f.name];
  return v !== undefined && v !== null && v !== "";
}

/** Short text for a field's value (longitudinal table, tooltips). */
export function displayValue(f: FieldDef, data: Data): string {
  if (f.type === "checkbox") {
    const codes = selectedCodes(data, f.name, f.type, f.choices);
    const extras = extraCheckboxOptions(data, f.name, f.choices).filter((o) => o.checked);
    return [...codes.map((c) => choiceLabel(f.choices, c) ?? c), ...extras.map((o) => o.code)].join("; ");
  }
  const v = data[f.name];
  if (v === undefined || v === null || v === "") return "";
  if (isChoiceType(f.type)) {
    const label = choiceLabel(f.choices, String(v));
    return label ? `${v} · ${label}` : String(v);
  }
  return formatValue(v, f.validation);
}

/** form_data keys not owned by any dictionary field (shown as "Other variables"). */
export function unownedKeys(fields: FieldDef[], data: Data, form: string): string[] {
  const owned = new Set<string>([`${form}_complete`]);
  const checkboxPrefixes: string[] = [];
  for (const f of fields) {
    for (const k of keysForField(f.name, f.type, f.choices)) owned.add(k);
    if (f.type === "checkbox") checkboxPrefixes.push(checkboxPrefix(f.name));
  }
  return Object.keys(data).filter((k) => !owned.has(k) && !checkboxPrefixes.some((p) => k.startsWith(p)));
}
