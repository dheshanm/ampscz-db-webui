/**
 * URL builders. The URL *is* the navigation state, so every jump (subject,
 * timepoint, form) is a plain link that Next can prefetch.
 */

export interface Scope {
  site?: string;
  network?: string;
  cohort?: string;
}

/** Query string carrying the subject-list scope used for prev/next navigation. */
export function scopeQuery(scope: Scope): string {
  const p = new URLSearchParams();
  for (const k of ["site", "network", "cohort"] as const) if (scope[k]) p.set(k, scope[k]!);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function pickScope(sp: Record<string, string | string[] | undefined>): Scope {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return { site: one(sp.site), network: one(sp.network), cohort: one(sp.cohort) };
}

export const routes = {
  subject: (id: string, scope: Scope = {}) => `/subjects/${id}${scopeQuery(scope)}`,
  form: (id: string, event: string, form: string, scope: Scope = {}) =>
    `/subjects/${id}/${event}/${form}${scopeQuery(scope)}`,
  medications: (id: string, scope: Scope = {}) => `/subjects/${id}/medications${scopeQuery(scope)}`,
  longitudinal: (id: string, form: string, scope: Scope = {}) =>
    `/subjects/${id}/longitudinal/${form}${scopeQuery(scope)}`,
  explore: (params: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
    return `/explore?${p.toString()}`;
  },
};

/** Matches /subjects/<id>/<rest> where rest is "<event>/<form>" or "longitudinal/<form>". */
export function subjectFormPathMatch(pathname: string): { id: string; rest: string } | null {
  const m = /^\/subjects\/([^/]+)\/(.+)$/.exec(pathname);
  return m ? { id: m[1], rest: m[2] } : null;
}
