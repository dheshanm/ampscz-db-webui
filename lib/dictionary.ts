import "server-only";

import { cacheLife } from "next/cache";
import { checkboxFieldName, isChoiceType, parseChoices } from "./choices";
import type { FieldDef } from "./display";
import { db } from "./db";
import { cleanLabel } from "./format";
import { refsIn } from "./piping";

export type Field = FieldDef;

interface Dictionary {
  fields: Field[];
  byForm: Map<string, Field[]>;
  byName: Map<string, Field>;
  /** Forms in dictionary order (order of first field). */
  forms: string[];
}

const TTL_MS = 60 * 60 * 1000;
let memo: { at: number; promise: Promise<Dictionary> } | null = null;

async function loadDictionary(): Promise<Dictionary> {
  // field_order = row position in the REDCap metadata export (written by
  // ampscz-formsdb import_data_dictionary.py). Physical (ctid) order is NOT
  // insertion order in Postgres, so never rely on it.
  const rows = await db
    .selectFrom("forms.data_dictionary")
    .selectAll()
    .orderBy("field_order")
    .execute();

  const fields: Field[] = rows
    .filter((r) => r.field_name && r.form_name)
    .map((r) => {
      const type = r.field_type ?? "text";
      return {
        name: r.field_name!,
        form: r.form_name!,
        sectionHeader: cleanLabel(r.section_header) || null,
        type,
        label: cleanLabel(r.field_label),
        choices: parseChoices(r.select_choices_or_calculations, type),
        choicesRaw: r.select_choices_or_calculations,
        note: cleanLabel(r.field_note) || null,
        validation: r.text_validation_type_or_show_slider_number,
        min: r.text_validation_min,
        max: r.text_validation_max,
        identifier: r.identifier === "y",
        branching: r.branching_logic,
        matrixGroup: r.matrix_group_name,
      };
    });

  const byForm = new Map<string, Field[]>();
  const byName = new Map<string, Field>();
  for (const f of fields) {
    if (!byForm.has(f.form)) byForm.set(f.form, []);
    byForm.get(f.form)!.push(f);
    byName.set(f.name, f);
  }
  return { fields, byForm, byName, forms: [...byForm.keys()] };
}

/**
 * Whole dictionary (~24k rows), memoised per server process. Kept out of
 * `use cache` on purpose: callers only need slices, and caching the full
 * structure would serialise megabytes on every hit.
 */
function getDictionary(): Promise<Dictionary> {
  if (!memo || Date.now() - memo.at > TTL_MS) {
    const promise = loadDictionary();
    memo = { at: Date.now(), promise };
    promise.catch(() => {
      if (memo?.promise === promise) memo = null;
    });
  }
  return memo.promise;
}

export async function getFormFields(form: string): Promise<Field[]> {
  "use cache";
  cacheLife("hours");
  return (await getDictionary()).byForm.get(form) ?? [];
}

export async function getField(name: string): Promise<Field | null> {
  "use cache";
  cacheLife("hours");
  return (await getDictionary()).byName.get(name) ?? null;
}

/** Accepts the exported name of a checkbox option too (`var___1`). */
export const findField = async (name: string): Promise<Field | null> =>
  (await getField(name)) ?? (await getField(checkboxFieldName(name)));

/**
 * The variable that `?field=` points to on a form page. `carried` is the name
 * to keep when moving between timepoints and subjects: none if the variable
 * belongs to another form.
 */
export async function getLinkedField(form: string, wanted: string | undefined) {
  const field = wanted ? await findField(wanted) : null;
  return { field, carried: field ? (field.form === form ? field.name : null) : wanted };
}

/** Fields that the form's labels, section headers and branching logic refer to, from any form. */
export async function getReferencedFields(form: string): Promise<Field[]> {
  "use cache";
  cacheLife("hours");
  const { byForm, byName } = await getDictionary();
  const names = new Set(
    (byForm.get(form) ?? []).flatMap((f) => [f.label, f.sectionHeader, f.branching].flatMap(refsIn).map((r) => r.name)),
  );
  return [...names].flatMap((n) => byName.get(n) ?? []);
}

/** Forms in dictionary order. */
export async function getDictionaryFormOrder(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  return (await getDictionary()).forms;
}

export interface FieldHit {
  name: string;
  form: string;
  type: string;
  label: string;
}

/** Whether charts can be colored by a variable: one answer per record, and few answers or a number. */
export function canColorBy(f: Pick<Field, "type" | "validation">): boolean {
  if (f.type === "text") return f.validation === "number" || f.validation === "integer";
  return f.type === "calc" || (isChoiceType(f.type) && f.type !== "checkbox");
}

/** Search variables by name or label (for Cmd+K and the Explore pickers). */
export async function searchFields(
  query: string,
  limit = 20,
  accept: (f: Field) => boolean = () => true,
): Promise<FieldHit[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const { fields } = await getDictionary();
  const exact: FieldHit[] = [];
  const prefix: FieldHit[] = [];
  const contains: FieldHit[] = [];
  for (const f of fields) {
    if (f.type === "descriptive" || !accept(f)) continue;
    const name = f.name.toLowerCase();
    const hit = { name: f.name, form: f.form, type: f.type, label: f.label.slice(0, 140) };
    if (name === q) exact.push(hit);
    else if (name.startsWith(q)) prefix.push(hit);
    else if (name.includes(q) || f.label.toLowerCase().includes(q)) contains.push(hit);
    if (exact.length + prefix.length >= limit) break;
  }
  return [...exact, ...prefix, ...contains].slice(0, limit);
}
