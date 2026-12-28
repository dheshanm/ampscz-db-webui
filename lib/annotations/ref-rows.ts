import type { RefKey } from "./refs";
import type { CommentRefsTable } from "./tables";

type KeyColumns = Pick<CommentRefsTable, "kind" | "med_id" | "source_form" | "med_idx" | "event" | "form" | "field">;

const NO_KEY = { med_id: null, source_form: null, med_idx: null, event: null, form: null, field: null };

export function keyToRow(key: RefKey): KeyColumns {
  switch (key.kind) {
    case "drug":
      return { ...NO_KEY, kind: key.kind, med_id: key.medId };
    case "entry":
      return { ...NO_KEY, kind: key.kind, source_form: key.sourceForm, med_idx: key.medIdx, med_id: key.medId };
    case "variable":
      return { ...NO_KEY, kind: key.kind, event: key.event, form: key.form, field: key.field };
  }
}

/** The database makes sure that the columns of a kind are filled in. Null for a kind this version doesn't know. */
export function rowToKey(r: KeyColumns): RefKey | null {
  switch (r.kind) {
    case "drug":
      return { kind: r.kind, medId: r.med_id! };
    case "entry":
      return { kind: r.kind, sourceForm: r.source_form!, medIdx: r.med_idx!, medId: r.med_id! };
    case "variable":
      return { kind: r.kind, event: r.event!, form: r.form!, field: r.field! };
    default:
      return null;
  }
}
