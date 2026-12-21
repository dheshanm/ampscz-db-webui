# AMPSCZ Forms Web UI

A read-only, REDCap-style viewer for the forms data that
[`ampscz-formsdb`](../ampscz-formsdb) loads into Postgres (`ampscz_db`).

- **Record status grid**: forms × timepoints for one subject, colored by `<form>_complete`.
- **Form view**: every dictionary field with labels, all options, the selected value(s), section headers, matrix groups and calc formulas. **Branching logic is evaluated** (fields whose logic is false are hidden, as in REDCap). An *Ignore branching logic* toggle shows everything. A field hidden by its logic that still holds data stays visible, flagged amber.
- **Longitudinal view**: one form, with variables × timepoints and changed values highlighted.
- **Explore**: distribution of any variable (split by cohort, network, site or timepoint) and trajectories across timepoints.
- **Fast navigation**: `⌘K` jumps to a subject, form or variable. `[` / `]` move between timepoints, `j` / `k` between subjects (within the current site/network/cohort filter), `g` opens the grid and `l` the longitudinal view.

## Setup

```bash
pnpm install
cp .env.example .env.local     # set DATABASE_URL (use a read-only role)
pnpm dev                       # http://localhost:3000
```

| Script | |
|---|---|
| `pnpm test` | Unit tests (choice parsing, checkbox keys, event order, stats) |
| `pnpm typecheck` / `pnpm lint` | Types and lint |
| `pnpm db:types` | Regenerate `lib/db-types.ts` from the live schema (kysely-codegen) |
| `pnpm build` | Production build. **Does not need the DB**: all data loads at request time |

Docker: see the header of `Dockerfile`. Bind the port to an internal interface only (the app has no login).

## Stack

Next.js 16 (App Router, Cache Components + Partial Prefetching), shadcn/ui (Radix), Tailwind 4, Kysely + `pg`, Recharts, Vitest.

Each page renders a static shell, and the data streams in behind `<Suspense>`. DB queries are `"use cache"` functions with `cacheLife("hours")`. The pipeline refreshes the data daily, so repeat views and prefetched links are instant.

## Data model notes (things the UI handles)

| Quirk | Where handled |
|---|---|
| Events are `<timepoint>_arm_<n>`; arm 1 = CHR, arm 2 = HC; sorted by visit order, not alphabetically | `lib/events.ts` |
| `select_choices_or_calculations` holds choices *or* a calc formula | `lib/choices.ts` |
| Checkboxes are stored as `field___code`, with `-` written as `_` (`-9` → `____9`) | `lib/choices.ts` |
| REDCap appends missing-data codes (`-3`, `-9`, `1901-01-01`, …) to every checkbox, and some options are no longer in the dictionary | `extraCheckboxOptions` |
| Form status (`<form>_complete`) lives in the `uncategorized` row of each event | `lib/queries/subjects.ts` |
| Status can exist without imported form data (shown as `∅`) | record grid, form sidebar |
| Fields are ordered by `field_order` (row position in the REDCap metadata export, written by the import). Physical `ctid` order isn't insertion order in Postgres | `lib/dictionary.ts` |
| Branching logic: `[var]`, `[event][var]`, checkbox `[var(code)]`, `= <> != < > <= >=`, `and`/`or`, `datediff`, `if`, arithmetic. Missing = blank; `<`/`>` on blank is false; unparseable logic is shown as "not evaluable" instead of guessed | `lib/branching.ts` |
| Numeric sentinels (`-3`, `-9`, `-99`, `999` = calc couldn't compute) are excluded from numeric charts by default, with excluded counts shown and a toggle to include them | `lib/queries/explore.ts` |
| RPMS dates carry a UTC offset | `lib/format.ts` |

## Adding a module (e.g. medications)

Subject-level views are registered in `lib/subject-views.ts`. For `forms_derived.medication_data`:

1. `lib/queries/medications.ts`: a cached query by `subject_id`. The types already exist in `lib/db-types.ts`.
2. `app/subjects/[subjectId]/medications/page.tsx`: follow the pattern in `app/subjects/[subjectId]/page.tsx` (Suspense + `SubjectHeader` + `KeyboardNav`).
3. Register it in `SUBJECT_VIEWS`. The subject tab bar appears once there are two or more views.

Top-level sections go in `NAV` in `components/nav/app-sidebar.tsx`.

## Security

- The app only reads: every DB session sets `default_transaction_read_only=on` and a 30 s `statement_timeout`.
- Use a dedicated SELECT-only role, not the pipeline's account.
- There is no login, so expose it only on the internal network. Identifier fields aren't in the DB (REDCap doesn't export them), so the UI shows all values as stored.
