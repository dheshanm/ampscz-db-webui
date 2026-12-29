# How the Diagnoses tab and the form summary read the SCID-5

Form: `scid5_psychosis_mood_substance_abuse`. All variables start with `chrscid_`, left out below. Schizotypal personality disorder has
a form of its own, see there.
The rules are data in `lib/scid/catalog.ts`; `pnpm test:scid` checks them against the database (read-only).

## Principles

1. **Results are shown as the interviewer coded them.** They are never worked out again from the symptoms.
2. **"Not assessed" is not "not met".** Blank, −3, −9, −99 and `NaN` mean that nothing is recorded.
3. **Symptom counts are counted from the items** (coded 3), because one of the form's totals is wrong (see Open points). If the
   form has another number, it is shown next to ours.

| Shown                    | Meaning                                                                   |
| ------------------------ | ------------------------------------------------------------------------- |
| Current / Past year      | Met (coded 3), and present in the period named in the tooltip             |
| Past / Earlier           | Met, but not in that period                                               |
| Met                      | Met, but the form doesn't say whether it is current                       |
| Not met                  | Coded otherwise, or ruled out: the tooltip names the criterion or the box |
| Unclear                  | Coded "?" (inadequate information)                                        |
| Not assessed             | Nothing recorded that settles it                                          |
| Met at Baseline (dashed) | The last earlier visit at which it was met, whatever this visit says      |

**Why "Not met" can stand next to "Met at Baseline":** follow-up SCIDs ask for updates since the last one, and past episodes "need not
be repeated". Of the subjects with major depressive disorder at Baseline, about 200 have a Month 12 SCID that rules it out by "no major
depressive episode" or by the box "never any clinically significant mood symptoms". The tab shows both and doesn't choose.

## Psychotic disorders

| Diagnosis                  | Met       | Current (past month) | Ruled out if coded 1    |
| -------------------------- | --------- | -------------------- | ----------------------- |
| Schizophrenia              | `c10` = 3 | `c52`                | `c2 c3 c5 c6 c7 c8 c9`  |
| Schizophreniform           | `c14` = 3 | `c60`                | `c2 c3 c5 c12 c13`      |
| Schizoaffective            | `c26` = 3 | `c54`                | `c2 c3 c22 c23 c24 c25` |
| Delusional                 | `c37` = 3 | `c53`                | `c2 c29 c30 c31`–`c36`  |
| Brief psychotic            | `c44` = 3 | `c61`                | `c2 c40`–`c43`          |
| Other specified            | `c50` = 3 | `c63`                | `c2 c48 c49`            |
| Due to a medical condition | `c71` = 3 | `c62`                | `c67`–`c70`             |
| Substance-induced          | `c78` = 3 | `c62`                | `c73`–`c77`             |

Also ruled out by the boxes `c1` (1: nothing in module B coded 3; 2: all due to a substance or medical condition, not used for the last
two) and `b23` (never any psychotic symptoms).

## Mood disorders

| Diagnosis                           | Met                 | Current             | Ruled out if coded 1                               |
| ----------------------------------- | ------------------- | ------------------- | -------------------------------------------------- |
| Bipolar I                           | `d3` = 3            | `d42`, past month   | `d2`                                               |
| Bipolar II                          | `d9` = 3            | `d42`, past month   | `d5`–`d8`                                          |
| Other specified bipolar             | `d23` = 3           | box `d25`           | `d21 d22`                                          |
| Major depressive                    | `d28` = 3           | `d58`, past month   | `d26 d27`                                          |
| Other specified depressive          | `d39` = 3           | box `d41`           | `d37 d38`                                          |
| Persistent depressive, past 2 years | `a153` = 3          | yes                 | `a140 a148`–`a152`, or `a147` < 2                  |
| Persistent depressive, earlier      | `a170` = 3          | no                  | `a157 a165`–`a169`, or `a164` < 2                  |
| Cyclothymic                         | `a138` = 3          | yes, past 2 years   | `a132`–`a137`                                      |
| Premenstrual dysphoric              | `a192` = 3          | yes, past 12 months | `a173 a188`–`a191`, or `a187` < 5                  |
| Bipolar, medical / substance        | `a198` / `a206` = 3 | box `a199` / `a207` | `a195`–`a197` / `a202`–`a205`, box `a194` / `a201` |
| Depressive, medical / substance     | `a213` / `a221` = 3 | box `a214` / `a222` | `a210`–`a212` / `a217`–`a220`, box `a209` / `a216` |

- The box `d1` (never clinically significant mood symptoms, or explained by schizoaffective disorder) rules out bipolar I and II,
  major depressive and the two "other specified" ones.
- A "current" box that isn't ticked reads "Met", not "Past": it can also have been left out.
- Severity: `d62` (depressive), `d46` and `d51` (bipolar). Remission: `d60`, `d44`.

## Substance use disorders

- Met with 2 or more of 11 criteria (10 for inhalants, PCP and hallucinogens: no withdrawal).
  Severity by DSM-5: 2–3 mild, 4–5 moderate, 6 or more severe.
- **Past year**: alcohol `e13_14`; sedatives, cannabis, stimulants, opioids, inhalants, PCP, hallucinogens, other: `e136_137` …
  `e150_151`. **Earlier**: `e33`; `e299_301` … `e327_329`. The past year goes first if both are met.
- Ruled out by the screening questions (`e1_a e1_b e20`; `e39`–`e46`; `e194`–`e201`) and the box `no_drug_lifetime`.

## Schizotypal personality disorder

Form: `scid5_schizotypal_personality_sciddpq`, variables start with `chrschizotypal_`. Rules in `lib/scid/schizotypal.ts`.

- **Its codes differ from those of the main SCID**: 0 absent, 1 subthreshold, 2 threshold, 3 "?" (there: 1, 2, 3, 4).
- **Met**: `summ` = 1, that is 5 or more of the 9 criteria `szt22a1`–`szt22a9` at threshold and criterion B `other_dx` = 0 (no other
  disorder explains them).
- **Not met**: fewer than 5 criteria, or `other_dx` = 1.
- **Unclear**: 5 or more criteria and `other_dx` = 3 ("?"). The form's own result is then "no" (1 record).
- **Not settled**: not all criteria are rated, or criterion B is missing.
- Criterion 5 (`szt22a5`) is worked out by the form: the highest of the paranoid items `par00a1`–`a4` and `a7`.
- Rated at screening only. In the Diagnoses tab its row spans the visits and names its own date. It is shown whenever it was rated,
  also if it isn't met.
- Notes that only say "n/a", "none" and the like are left out of the summary.

## Visits

- Baseline, Month 12, Month 24 and conversion. A conversion visit stands where its interview date puts it.
- Records without any rating read "No SCID" with the recorded reason. Those at other visits are left out.

## Summary above the form

Same rules, for one visit (`lib/scid/visit.ts`).

- **New since …**: met at this visit, coded "not met" at the previous SCID, and not met at any earlier one. If the previous SCID didn't
  assess it, nothing is said.
- **Counts**: symptoms or criteria coded 3, counted from the items; shown if there is at least one. The line marks the cutoff: 5 of 9
  depressive symptoms, 3 of 7 manic or hypomanic ones (4 if the mood is only irritable), 2 criteria of a use disorder. Reaching it isn't
  a diagnosis: duration, impairment and exclusions count too.

## Where checkboxes are stored

ProNET's checkboxes (`c1___1`, `d1___1` …) are not in the form's record but in the `uncategorized` record of the same visit. The app
reads both, in the tab, the form views and Explore. Some PRESCIENT forms store `True` / `False` instead of 1 / 0; both count.

## Open points for the PIs

1. **`a67` is wrong in the data dictionary.** The total of current manic symptoms adds `a61` (racing thoughts) twice. On 2026-12-29,
   73 of 158 totals differed from the items; 8 wrongly reached 3 symptoms, none of them coded as a manic episode.
2. **Irritable mood only.** DSM-5 then asks for 4 manic symptoms instead of 3, which the form doesn't check. 3 episodes are coded as met
   with fewer than 4.
3. **Follow-ups that contradict an earlier diagnosis** (see above): should a lifetime diagnosis be carried forward for analyses?
4. **Psychotic symptoms** are asked as "have you ever", but follow-ups often rate them lower: of 21 subjects with threshold auditory
   hallucinations at Baseline, 9 are subthreshold and 4 absent at Month 12.
5. **Criterion 5 of schizotypal personality disorder** (`szt22a5`) reads "absent" if a paranoid item is coded "?" and the others are
   absent (7 records on 2026-12-29), or if they only hold missing-data codes (7 records).
