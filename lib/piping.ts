/**
 * REDCap "piping": `[var]`, `[event_arm_n][var]` and `[var(code)]` in a label
 * stand for a recorded value. The same references occur in branching logic.
 */

import {
  checkboxKey,
  type Choice,
  choiceLabel,
  extraCheckboxOptions,
  isChecked,
  isChoiceType,
  isMissingCode,
  selectedCodes,
} from "./choices";
import { formatValue } from "./format";

export interface FieldRef {
  /** Event named in the reference; without it, the event of the record. */
  event?: string;
  name: string;
  /** Checkbox option. */
  code?: string;
}

/** The reference as REDCap writes it; also the key in a `ResolvedRefs` map. */
export function refKey({ event, name, code }: FieldRef): string {
  return `${event ? `[${event}]` : ""}[${name}${code !== undefined ? `(${code})` : ""}]`;
}

const REF_RE = /(?:\[([a-z0-9_]+_arm_\d+)\])?\[([a-z0-9_]+)(?:\(([^()[\]]+)\))?\]/gi;

/**
 * Text and references, in order. Labels also use brackets for prose ("[DRUG]"),
 * which can look like a reference: only a dictionary lookup tells them apart.
 */
export function splitRefs(text: string): (string | FieldRef)[] {
  const parts: (string | FieldRef)[] = [];
  let end = 0;
  for (const m of text.matchAll(REF_RE)) {
    if (m.index > end) parts.push(text.slice(end, m.index));
    const ref: FieldRef = { name: m[2] };
    if (m[1]) ref.event = m[1];
    if (m[3] !== undefined) ref.code = m[3].trim();
    parts.push(ref);
    end = m.index + m[0].length;
  }
  if (end < text.length) parts.push(text.slice(end));
  return parts;
}

export function refsIn(text: string | null | undefined): FieldRef[] {
  return text ? splitRefs(text).filter((p) => typeof p !== "string") : [];
}

/** What the lookup needs of a dictionary field. */
export interface RefField {
  name: string;
  form: string;
  type: string;
  label: string;
  choices: Choice[];
  validation: string | null;
}

export interface ResolvedRef {
  name: string;
  form: string;
  event: string;
  label: string;
  /** Value to show; empty when blank. */
  text: string;
  /** Stored code, when `text` is the label of a choice. */
  code?: string;
  state: "value" | "blank" | "missing";
  /** Where the value was recorded; null without a record there. */
  href: string | null;
}

/** By `refKey`. References to unknown variables are absent. */
export type ResolvedRefs = Record<string, ResolvedRef>;

type Data = Record<string, unknown>;

function resolveValue(field: RefField, ref: FieldRef, data: Data): Pick<ResolvedRef, "text" | "code" | "state"> {
  if (field.type === "checkbox") {
    if (ref.code !== undefined) {
      return { text: isChecked(data[checkboxKey(field.name, ref.code)]) ? "Checked" : "Unchecked", state: "value" };
    }
    const labels = selectedCodes(data, field.name, field.type, field.choices).map((c) => choiceLabel(field.choices, c) ?? c);
    if (labels.length > 0) return { text: labels.join(", "), state: "value" };
    const extras = extraCheckboxOptions(data, field.name, field.choices).filter((o) => o.checked);
    if (extras.length === 0) return { text: "", state: "blank" };
    return { text: extras.map((o) => o.code).join(", "), state: extras.every((o) => o.missingCode) ? "missing" : "value" };
  }
  const raw = data[field.name];
  if (raw === undefined || raw === null || raw === "") return { text: "", state: "blank" };
  if (isChoiceType(field.type)) {
    const label = choiceLabel(field.choices, String(raw));
    if (label) return { text: label, code: String(raw), state: "value" };
  }
  return { text: formatValue(raw, field.validation), state: isMissingCode(raw) ? "missing" : "value" };
}

/** Long enough to recognise the question; the full label is on the variable's own row. */
const LABEL_MAX = 200;

export function resolveRefs(
  keys: Iterable<string>,
  ctx: {
    event: string;
    values: Record<string, Data>;
    fields: Map<string, RefField>;
    hrefFor: (field: RefField, event: string) => string | null;
  },
): ResolvedRefs {
  const out: ResolvedRefs = {};
  for (const key of keys) {
    if (key in out) continue;
    const ref = refsIn(key)[0];
    const field = ref && ctx.fields.get(ref.name);
    if (!field) continue;
    const event = ref.event ?? ctx.event;
    out[key] = {
      name: field.name,
      form: field.form,
      event,
      label: field.label.length > LABEL_MAX ? `${field.label.slice(0, LABEL_MAX)}…` : field.label,
      ...resolveValue(field, ref, ctx.values[event] ?? {}),
      href: ctx.hrefFor(field, event),
    };
  }
  return out;
}

/** What REDCap shows for a blank value. */
export const BLANK = "____";

/** Label with the values filled in, as plain text (search, menus). */
export function pipeText(text: string, refs: ResolvedRefs): string {
  return splitRefs(text)
    .map((p) => {
      if (typeof p === "string") return p;
      const key = refKey(p);
      const r = refs[key];
      return r ? r.text || BLANK : key;
    })
    .join("");
}
