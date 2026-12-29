# AMPSCZ Forms Web UI

A read-only, REDCap-style viewer for the forms data that
[`ampscz-formsdb`](../ampscz-formsdb) loads into Postgres (`ampscz_db`).

- **Record status grid**: forms × timepoints for one subject, colored by `<form>_complete`.
- **Form view**: every dictionary field with labels, all options, the selected value(s), section headers, matrix groups and calc formulas. **Branching logic is evaluated** (fields whose logic is false are hidden, as in REDCap). An *Ignore branching logic* toggle shows everything. A field hidden by its logic that still holds data stays visible, flagged amber.
  - **Form text**: REDCap's descriptive fields (headings, instructions, hints), shown when their logic is true, as in REDCap. One switch hides them all. They all look alike on purpose: the wording doesn't tell a warning from a hint ("Interview date must be at least …" shows whenever the consent date is known).
  - **References** such as `[chrpharm_med4_offset]` in a label show the recorded value. Hover or focus shows the variable, form and timepoint, and a click goes there. `____` is a blank value. Names that aren't in the dictionary stay as written.
  - **Branching badge**: hover to see the values that decided the result, and whether one of them is a missing-data code (`1903-03-03`), which can make a condition true by accident.
  - **Find** (`/`) filters by variable name or label. *Jump to section* lists the section headers, or the short headings of forms without any.
  - **Links to a variable**: `/subjects/<id>/<event>/<form>?field=<variable>`, or shorter to type, `/subjects/<id>/<event>/<variable>`. The linked row is always shown, even if it would be hidden. Click a variable name to link to it, or the icon next to it to copy the link. The link is kept when moving between timepoints and subjects.
- **Longitudinal view**: one form, with variables × timepoints and changed values highlighted.
- **Medications** (subject tab): timeline of `forms_derived.medication_data`, one row per drug and one bar per entry, colored by class family (8 psychotropic families + gray "other"; non-benzodiazepine anxiolytics such as gabapentin have their own, as they are not part of the benzodiazepine exposure). Special codes (111 not coded, 777 name unknown, 888 no information) are hatched bars; a 777 / 888 without an end date runs to the right edge, because the measures treat it as covering every later day. The axis shows calendar dates **and** study days (DPdash convention: consent = day 1, no day 0), with consent and visit markers. *Legend* explains the bars and marks a subject has. Clicking a class dims all others; it combines with the *Missing* buttons (e.g. antipsychotics without a dose). The rows of a section can be dragged into another order by the left edge of a row, e.g. for a screenshot; *Reset order* sorts them by start date again, and so does a reload. The default view starts 14 days before consent for every subject; the *Full history* toggle shows the complete timeline (as does a missing consent date). The selected range, *Full history*, the view range and the equivalence table are in the URL (`from`, `to`, `full`, `view`, `eq`), so a view can be shared; going to another subject starts at consent again. Bars and names open the entry in its source form, highlighted. "No meds" answers (code 999) are a row on top, *No medications*, with a thin outline per period; its tooltip names the medications recorded in the same period. An onset coded −3 / 1903 means "from the start" for these answers (`start_date_source` = `from_start`): it covers every earlier day and sorts before every date. With an unknown start, only the last day of the answer is compared. They count in no number and no measure. *Table view* lists the medications, and every "no meds" entry too with its switch on. Its columns sort by a click on their header. Those that don't fit are left out, in the order duration, status, compliance, class, indication; *Columns* shows or hides them for good (kept in this browser, for every subject). The info icon beside a name shows every field, as the tooltip of its bar does. Sorting and columns use [TanStack Table](https://tanstack.com/table); see `lib/medication-table.ts`. The search looks in the name, class, indication, dose / use, dates and status, also where a column is hidden, and each of its words has to match. It marks what it found; when that is in a hidden column, the info icon and the text in its card are marked. Undated entries and undated "no meds" answers are listed below the chart.
  - **Doses**: within the row of a drug, each dose has its own line, the highest on top, so a dose change is a step up or down. A line is only reused by the same dose (for intermittent use: the same dose and frequency). The *Dose* and *Compl.* columns show the values of each line, level with its bars; the compliance is a range (`95% to 99%`) when the entries on a line differ. With several entries in a row, each bar shows its own dose and compliance above it, where there is room. Entries outside the window are noted on the line of their dose. Rows go by `med_id`, as the dose measures do; codes that stand for several drugs (special codes, "… BUT NAME UNKNOWN", groups like antihistamines: see `lib/medication-lanes.ts`) keep a row per entry. The default view has a section for current and one for past entries; *Full history* merges them, so a drug taken before and during the study is one row, in the order the drugs were first taken.
  - **Missing information**: *Dose* and *Compl.* columns show the value, `?` (missing) or `n/a` (not asked: REDCap only asks for compliance with daily use, and for the frequency with intermittent use). Intermittent entries show the dose per intake with its frequency (`0.125 mg × 50/mo`). The `?` is amber where it makes an antipsychotic / benzodiazepine dose measure NA, gray elsewhere. A bar is hollow without a dose and pale without compliance or frequency. The tooltip lists every field, including the missing ones. The *Missing* buttons count the entries per gap; clicking one dims all others. A green check means nothing is missing, and no entry has an unknown medication or contradictory dates.
  - **Last update**: the date of last data entry on the current-medication forms (`chrpharm_date_mod`; for RPMS the last-modified date), in the top bar and the legend. The timeline is shaded after it, because nothing is recorded there yet. *N visits since* counts visits more than 30 days later. `forms.source_mdate` isn't used: it is the date of the export file.
  - **View range**: in *Full history*, the axis on top always spans the whole history, with a small bar per entry. Drag its ends, drag between them, or type dates to choose what is shown below (at least 14 days); *Show all* resets it. The number of days shown is next to its label. It only changes what is drawn, never a measure. A drug without an entry in the view keeps its row, with a note. A red line on this axis marks the selected range.
  - **Selected range**: what the measures are computed for, independent of the view. Its end is the date of the date slider (below), its start is the first record unless set, with the bracket handle or the *From* field; *First record* resets it. With a start, the cumulative doses, days taken and cumulative curve only count days in the range; every other measure is about the end date. Its number of days is beside the dates and on the row with its handles, first and last day included (like *Days taken*); without a start it counts from the first known start of any medication. On the axis, both ends show their date and study day and mark a visit on that date (dashed for the start, solid for the end). A date outside the view is an arrow at that edge.
  - **Date slider**: drag the handle of the date line (or use the arrow keys, the date field or the visit buttons) to compute the `forms_derived.medication_derived` measures on any date: cumulative and same-day antipsychotic / benzodiazepine dose, days taken, history, current use per class and age at first psychotropic. It starts at consent (study day 1). The line runs through the axis, which shows its date and study day, and marks a visit on that date. Under the timeline, the daily dose (prescribed as a line, taken as the fill; each step wide enough is labelled with the prescribed dose, and the taken dose if it differs) and the cumulative dose are shown over time, with the values on the selected date beside each chart. The axis with the slider stays at the top of the page while scrolling, unless the window is so narrow that the timeline scrolls sideways. A class without any records is a single line in the panel.
  - **Breakdown tooltips**: hover (or tab to) a value in the panel to see what it is made of: per drug the equivalence factor, subtotal and share, and a dose history (dates, mg/day, compliance, days). The dates are those on which a record supplies the dose, which can be fewer than recorded: a later record of the same drug replaces it. *Days taken* lists the days per drug and the overlap that counts once; the other values list the records behind them. For an NA, the tooltip gives the reasons and the breakdown of the known part.
  - **NA** follows the pipeline's rules, and the record that caused it is named. The *known* value beside an NA covers only the days with a known state, dose (and frequency, if intermittent) and (for taken) compliance. It is not the derived measure.
  - **Intermittent use** (PRN, depot, `med_use = 2`): the recorded dose is per intake, so the measures use the average daily dose, dose × frequency per month ÷ 30.4375, for prescribed and taken alike (the frequency counts doses taken; compliance isn't asked). Without a frequency they are NA. *Days taken* still counts the whole period of use, not the days with an intake.
  - Undated past medications count in full from consent on, and make the totals NA before it. (The pipeline counts them at any date, but only evaluates the screening and baseline visits.)
  - With a start of the selected range, the cumulative measures are not those of `medication_derived`, which always count from the first record. What is missing in a record that ended before the range doesn't make them NA. Undated past medications are left out of a range that starts on or after consent, and make an earlier one NA.
  - The visit buttons use the estimated visit dates, which can differ from the PSYCHS interview dates used in `medication_derived`.
- **Explore**: chart one variable across subjects. Start from a question, a form's list of variables, or the search. All settings are in the URL, so any view can be shared.
  - **Dates** are histograms by week, month, quarter or year, or in **study days** (consent = day 1, as in Medications) with the median and quartiles per group. The bin size is automatic unless chosen, and widened when it would give more than 240 bars.
  - **Color** by visit (CHR and HC together), cohort, network, site, or another variable. Visits have an order, so their colors run from light to dark; unscheduled ones (conversion, floating forms) are gray. More than 8 visits or sites are shown as a grid. Click a legend entry to make a group stand out.
  - **Color by variable** uses the value at the same visit, or else the subject's only value if it was recorded once (sex assigned at birth). Anything else is "Not recorded". It works for single-choice variables and numbers (in four ranges).
  - **Records**: click a bar or cell to list what it counts. Each record links to the variable in its form.
  - **Coverage**: how many of the form's records have the variable, per network. Some variables exist in only one: `chrsofas_entry_date_fu` is never recorded in PRESCIENT, `chrsofas_interview_date_fu` is recorded in both.
  - **Trajectories** of numeric variables across timepoints.
- **Flags and notes**: next to the subject's ID, on all its pages. Everyone sees them, with who wrote them and when.
  - **Flag**: one per subject, with an optional note that says why. *Flag* opens the panel with the notes to write it, and closes it again. While the subject is flagged, the panel shows this note at the top, and the thread only a line in its place. Once the flag is cleared, it is in the thread like any other note. If a flag has no note, anyone can add one. The Overview shows the latest flags, and *Subjects → Flagged* all of them; `j` / `k` then step through these only. After clearing the flag of the current one, they go on from its place.
  - **Notes**: one thread per subject, in a panel that stays open from page to page, beside the page if the window is wide enough (1280 px). Its edge can then be dragged; the browser remembers the width, and a double-click resets it. Notes in a row by the same person show the name once, and the date once per day. Each note links to the page it was written on; the thread also shows when the flag was set and cleared. Only the author can edit or delete a note. *Copy link* in its menu gives a link to that page with the note open (`?note=<id>`). Unsent text is kept while moving between subjects, but not over a reload.
  - **Notes on a variable**: point at a row in the form view and click the note icon next to the variable's name. The note is about that variable at that visit. Variables with notes show their number, also in the longitudinal view.
  - **Mentions**: `@` in a note lists the subject's medications (a drug, or one of its entries with dose and dates) and, on a form page, the variables of that form. Medications have the color and name of their class, as on the timeline. The shading behind an entry shows which one it is, from the drug's first to its last, in equal steps rather than to scale. A medication links to the timeline (`?med=<med_id>`, and `&entry=<form>:<number>` for one entry), which keeps its range and zoom; a variable links to its form. Pointing at a mention shows what the data has now, and the way to the source form of an entry. On the Medications page, an entry pointed at in the list or in a note is highlighted on the timeline, and while the list is open, a click on a bar mentions that entry.
- **Fast navigation**: `⌘K` jumps to a subject, form or variable (on a form page also to the variable in that record). `[` / `]` move between timepoints, `j` / `k` between subjects (within the current site/network/cohort/mark filter), `g` opens the grid and `l` the longitudinal view.

## Setup

```bash
pnpm install
cp .env.example .env.local     # set DATABASE_URL (use a read-only role)
pnpm dev                       # http://localhost:3000
```

| Script | |
|---|---|
| `pnpm test` | Unit tests (choice parsing, checkbox keys, event order, stats) |
| `pnpm test:parity` | Compares `lib/medication-exposure.ts` with every dated row of `forms_derived.medication_derived` (needs the DB, read-only). Run it after changing the medication rules or dose tables on either side |
| `pnpm typecheck` / `pnpm lint` | Types and lint |
| `pnpm format <files>` | Prettier (`.prettierrc.json`). Not yet applied to the whole repository |
| `pnpm db:types` | Regenerate `lib/db-types.ts` from the live schema (kysely-codegen) |
| `pnpm build` | Production build. **Does not need the DB**: all data loads at request time |

`pnpm start` counts as production: without sign-in settings it needs `AUTH_DISABLED=true` in `.env.local`.

Docker: see the header of `Dockerfile`. Server setup: [`deploy/README.md`](deploy/README.md).

## Sign-in

Optional, and controlled by environment variables only (see `.env.example`). It works with any OpenID Connect provider; production uses Authentik.

| Environment | Sign-in variables | Result |
|---|---|---|
| Development | none | No login |
| Any | all | Login required |
| Any | some | The server stops and names the missing ones |
| Production | none | The server stops, unless `AUTH_DISABLED=true` |

- [better-auth](https://better-auth.com) runs without a database: the session is an encrypted cookie that lasts 12 hours from sign-in (`lib/auth.ts`).
- `proxy.ts` checks every request except the sign-in page, its API and the static assets. Pages and route handlers check again, so **a new page must call `requireUser()`** (`lib/session.ts`) before it loads data, and a new route handler `readViewer()`.
- The build doesn't know whether sign-in is on. Read the request (`headers()`, `connection()`) before the settings, or the answer is baked into the static page.
- Without a session store, single sessions can't be revoked. Someone removed at the provider keeps access until their session ends, and a copied cookie outlives signing out. To end all sessions, change `BETTER_AUTH_SECRET`.
- Signing out doesn't end the provider's own session.
- better-auth's own user IDs change after a restart. `Viewer.user.id` is the provider's ID (`sub`), which doesn't. Names and IDs only come from the provider: `/api/auth/update-user` is switched off.

## The app's own tables

What users write is kept in a Postgres schema that belongs to this app, `lib/annotations/`.

| Server | Schema |
|---|---|
| Production with sign-in | `webui` |
| Anything else: development, `pnpm start` without a login | `webui_dev`, with "Guest" as the author |

- **Migrations** run when the server starts, with Kysely's migrator. To change a table, add a file in `lib/annotations/migrations/` and list it in `index.ts`. Never change a deployed one, and only add, so that older code still runs after a rollback.
- To start over in development, stop the app and run `node --env-file=.env.local scripts/drop-schema.mjs webui_dev`. It shows what is in the schema and asks first. For the server, see `deploy/README.md`.
- If the tables can't be created or reached, the log says so and the forms still work. It tries again every half minute.
- Nothing refers to the pipeline's tables with a foreign key: it deletes and rebuilds rows, which would fail or take the notes along. Check IDs in the app when writing.
- What a note refers to is in `note_refs`. A mention is one U+FFFC character in the text, matched to its rows by order (`lib/annotations/note-text.ts`). The browser only sends keys: the server looks them up in the subject's data and writes the label (`lib/queries/note-refs.ts`).
- A medication entry is identified by its place in the form (`source_form`, `med_idx`), where a site can put another drug later. So `med_id` is stored too, and a link whose entry has changed says so.
- Notes are stored as plain text, not in the format of the editor (Tiptap), and only hidden when deleted (`deleted_at`).
- The notes panel belongs to the layout, so that it stays open. The subject's header hands it the thread (`show()` in `components/annotations/notes-provider.tsx`).
- The author comes from `getAuthor()` (`lib/session.ts`), never from the browser.

## Stack

Next.js 16 (App Router, Cache Components + Partial Prefetching), better-auth, shadcn/ui (Radix), Tailwind 4, Kysely + `pg`, Zod, Tiptap, Recharts, Vitest.

Each page renders a static shell, and the data streams in behind `<Reveal>` (`<Suspense>` with a fade). DB queries are `"use cache"` functions with `cacheLife("hours")`. The pipeline refreshes the data daily, so repeat views and prefetched links are instant.

Loading states:

- Skeletons mirror their page (`components/skeletons.tsx`). A new page or subject view needs its own.
- The app header shows the page's title or subject from a parallel route, `app/(app)/@header`. Every page needs a `page.tsx` at the same path in there: without one, the header keeps showing the previous page's after a client navigation.
- Prefetched pages skip the skeleton, but a prefetch stops at the first request-time read. On subject pages, don't call `connection()`; for today's date use the cached `getToday()`. Once a skeleton shows, it stays for about 300 ms even if the data is ready sooner.
- Link with `components/nav/app-link`, not `next/link`: it shows a progress bar when a navigation isn't instant.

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
| Numeric sentinels (`-3`, `-9`, `-99`, `999` = calc couldn't compute) are excluded from numeric charts by default, with excluded counts shown and a toggle to include them | `lib/explore-groups.ts` |
| Labels and logic refer to variables of other forms (`[var]`) and events (`[event][var]`); brackets are also used for prose (`[lose/gain]`) | `lib/piping.ts` |
| RPMS dates carry a UTC offset | `lib/format.ts` |
| Missing dates are stored as `1903-03-03` / `1909-09-09` or as the numbers `-3` / `-9`. Date charts leave them out and state the count | `lib/date-bins.ts` |
| A chart and the list of records behind its bars come from the same assignment (`analyse`), so they can't disagree | `lib/explore-analysis.ts` |

## Adding a subject-level module

Subject-level views are registered in `lib/subject-views.ts` (Medications is the reference example):

1. `lib/queries/<module>.ts`: a cached query by `subject_id` (see `lib/queries/medications.ts`).
2. `app/(app)/subjects/[subjectId]/<module>/page.tsx`: follow the `medications` page next to it (`requireUser()` + Suspense + `SubjectTabs` + `KeyboardNav`).
3. `app/(app)/@header/subjects/[subjectId]/<module>/page.tsx`: the `SubjectBar` for the app header. Its `hrefFor` is where previous / next subject lands.
4. Register it in `SUBJECT_VIEWS` so it appears in the subject tab bar.

Top-level sections go in `NAV` in `components/nav/app-sidebar.tsx`.

## Security

- Forms data is only read: every session of `lib/db.ts` sets `default_transaction_read_only=on` and a 30 s `statement_timeout`.
- Only `lib/annotations/db.ts` can write. Its `search_path` is the app's own schema, but that is no access control: the role should be allowed nothing else.
- Use dedicated roles, not the pipeline's account: a SELECT-only one for `DATABASE_URL`, and one that owns the app's schema for `WEBUI_DATABASE_URL` (see [`deploy/README.md`](deploy/README.md)).
- Without sign-in, keep the app on 127.0.0.1. With it, any account that the provider lets into the application sees all data; there are no roles. Identifier fields aren't in the DB (REDCap doesn't export them), so the UI shows all values as stored.
