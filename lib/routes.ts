/**
 * URL builders. The URL *is* the navigation state, so every jump (subject,
 * timepoint, form) is a plain link that Next can prefetch.
 */

export interface Scope {
  site?: string;
  network?: string;
  cohort?: string;
  /** Only subjects that someone flagged. */
  mark?: Mark;
}

export const MARKS = ["flagged"] as const;
export type Mark = (typeof MARKS)[number];

/** Query string carrying the subject-list scope used for prev/next navigation, and the linked variable. */
export function scopeQuery(scope: Scope, field?: string | null): string {
  const p = new URLSearchParams();
  for (const k of ["site", "network", "cohort", "mark"] as const) if (scope[k]) p.set(k, scope[k]!);
  if (field) p.set("field", field);
  const s = p.toString();
  return s ? `?${s}` : "";
}

type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Drug (med_id) that a link to the Medications tab points to (`?med=`). */
export const pickMed = (search: { get(name: string): string | null }): number | null => {
  const raw = search.get("med") ?? "";
  return /^-?\d{1,9}$/.test(raw) ? Number(raw) : null;
};

/** One entry of that drug (`?entry=`), as its medKey: "past_pharmaceutical_treatment:2". */
export const pickMedEntry = (search: { get(name: string): string | null }): string | null => {
  const raw = search.get("entry") ?? "";
  return /^\w{1,100}:\d{1,4}$/.test(raw) ? raw : null;
};

/** Variable that a form link points to (`?field=`). */
export const pickField = (sp: SearchParams): string | undefined => one(sp.field)?.trim() || undefined;

export function pickScope(sp: SearchParams): Scope {
  return {
    site: one(sp.site),
    network: one(sp.network),
    cohort: one(sp.cohort),
    mark: MARKS.find((m) => m === one(sp.mark)),
  };
}

export const routes = {
  subject: (id: string, scope: Scope = {}) => `/subjects/${id}${scopeQuery(scope)}`,
  /**
   * `field` scrolls to a variable. In the query, not the #hash: the server needs
   * it, and a hash is lost when signing in. `/subjects/<id>/<event>/<variable>`
   * redirects here.
   */
  form: (id: string, event: string, form: string, scope: Scope = {}, field?: string | null) =>
    `/subjects/${id}/${event}/${form}${scopeQuery(scope, field)}`,
  medications: (id: string, scope: Scope = {}) => `/subjects/${id}/medications${scopeQuery(scope)}`,
  diagnoses: (id: string, scope: Scope = {}) => `/subjects/${id}/diagnoses${scopeQuery(scope)}`,
  psychs: (id: string, scope: Scope = {}) => `/subjects/${id}/psychs${scopeQuery(scope)}`,
  /** The timeline scrolls to this drug, or to one entry of it (`entry` is its medKey). */
  medication: (id: string, medId: number, entry?: string) =>
    `/subjects/${id}/medications?med=${medId}${entry ? `&entry=${entry}` : ""}`,
  longitudinal: (id: string, form: string, scope: Scope = {}) => `/subjects/${id}/longitudinal/${form}${scopeQuery(scope)}`,
  /** `row` is the key of a drug in the table: the page scrolls to it. (`drug` lists its subjects.) */
  equivalents: (table: string, row: string) => `/equivalents?${new URLSearchParams({ table, row })}`,
  explore: (params: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
    return `/explore?${p.toString()}`;
  },
};

/** What a link to the page someone is on should keep: everything but the list they came from, and the note they opened. */
export function withoutScope(pathname: string, search: string): string {
  const p = new URLSearchParams(search);
  for (const k of ["site", "network", "cohort", "mark", "note"]) p.delete(k);
  return pathname + (p.size > 0 ? `?${p}` : "");
}

/** The opposite: a link made by `withoutScope`, opened from within a list. */
export function withScope(path: string, scope: Scope): string {
  const query = scopeQuery(scope).slice(1);
  return query ? `${path}${path.includes("?") ? "&" : "?"}${query}` : path;
}

/** Opens the panel at a note, on the page it was written on. */
export function withNote(path: string, noteId: number): string {
  return `${path}${path.includes("?") ? "&" : "?"}note=${noteId}`;
}

/**
 * A link from `routes.medication` with the settings of the tab (range, full history…) from the first of
 * `shown` that is a link to it too. Without them, the entry could be outside the window.
 */
export function keepMedicationView(path: string, ...shown: string[]): string {
  const [page, target] = path.split("?");
  const settings = shown.map((s) => s.split("?")).find(([shownPage]) => shownPage === page)?.[1];
  const p = new URLSearchParams(settings);
  for (const k of ["med", "entry"]) p.delete(k);
  return `${page}?${[p.toString(), target].filter(Boolean).join("&")}`;
}

/** Matches /subjects/<id>/<rest> where rest is "<event>/<form>" or "longitudinal/<form>". */
export function subjectFormPathMatch(pathname: string): { id: string; rest: string } | null {
  const m = /^\/subjects\/([^/]+)\/(.+)$/.exec(pathname);
  return m ? { id: m[1], rest: m[2] } : null;
}

/** The subject, event and form of a form page; null elsewhere (also in the longitudinal view). */
export function recordPathMatch(pathname: string): { id: string; event: string; form: string } | null {
  const m = /^\/subjects\/([^/]+)\/([^/]+_arm_\d+)\/([^/]+)$/.exec(pathname);
  return m ? { id: m[1], event: m[2], form: m[3] } : null;
}
