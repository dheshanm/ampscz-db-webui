# How the PSYCHS tab reads the PSYCHS

The rules are data in `lib/psychs/catalog.ts`; `pnpm test:psychs` checks them against the database (read-only).

## Forms and variables

One interview over two forms, in three versions that differ only in the prefix of their variables:

| Version      | Prefix           | Symptoms 1–8        | Symptoms 9–15, overall criteria |
| ------------ | ---------------- | ------------------- | ------------------------------- |
| Screening    | `chrpsychs_scr_` | `psychs_p1p8`       | `psychs_p9ac32`                 |
| Follow-up    | `chrpsychs_fu_`  | `psychs_p1p8_fu`    | `psychs_p9ac32_fu`              |
| HC follow-up | `hcpsychs_fu_`   | `psychs_p1p8_fu_hc` | `psychs_p9ac32_fu_hc`           |

Variables of a symptom are `<symptom 1–15><part><item>`, such as `1d1`:

| Part | Time frame               | Asked at    | Severity                      |
| ---- | ------------------------ | ----------- | ----------------------------- |
| A    | Lifetime                 | Screening   | `a1`                          |
| B    | Past year                | Screening   | `b0`                          |
| C    | Since the previous visit | Follow-ups  | `c1`                          |
| D    | **Past month**           | Every visit | `d1`, and its frequency: `d2` |

## Principles

1. **The past month is what is compared across visits**, because it is the only time frame asked at all of them. If a symptom was higher
   since the previous visit, the cell says so (▴5). That is the case in about 11% of the follow-up visits.
2. **The status is the one the form worked out.** It is never worked out again.
3. **"Not rated" is not 0.** Blank, −3, −9, −99 and `NaN` mean that nothing is recorded.
4. **No total without all of its ratings.** The tab says "12 of 15 rated" instead.

## Status

`ac31` (SIPS current status):

| Code  | Shown             | Note                                                                    |
| ----- | ----------------- | ----------------------------------------------------------------------- |
| 1     | Psychosis         | At follow-ups: criteria met at this **or an earlier** visit, see below  |
| 2     | Progression       | CHR                                                                     |
| 3     | Persistence       | CHR                                                                     |
| 4     | Partial remission | CHR                                                                     |
| 5     | Full remission    | CHR                                                                     |
| blank | Never CHR         | Only if `ac1` and `ac27`–`ac30` are all 0, as the note of the form says |
| blank | Not determined    | Otherwise: the form isn't complete enough                               |

Psychosis at follow-ups: "First met" = `ac1_conv` is 1. "Met again" = `ac1_curr` is 1, met since the previous visit. "Met earlier" =
neither.

The line "Conversion to psychosis" is the study's own record (`forms_derived.conversion_status`, from the conversion form). It can differ
from the PSYCHS, see Open points.

## Totals of the past month

| Score  | Range | Made of                                                                                                     |
| ------ | ----- | ----------------------------------------------------------------------------------------------------------- |
| PSYCHS | 0–90  | Sum of the 15 severities                                                                                    |
| SIPS   | 0–30  | Sum of P1 = highest of 1, 3, 4, 5, 6; P2 = 2; P3 = highest of 7, 8; P4 = highest of 9–14; P5 = 15           |
| CAARMS | 0–144 | Severity × frequency per symptom; sum of the highest of: symptom 1; symptoms 2–8; symptoms 9–14; symptom 15 |

They are computed from the ratings, because `forms_derived.calculated_outcomes` had no row for about 1,100 completely rated visits. The
groups of the SIPS and CAARMS totals were found by comparing with it. On 2026-12-29, of the visits that have both, these agreed:

| Score  | Agree  | Of     |
| ------ | ------ | ------ |
| PSYCHS | 13,616 | 13,628 |
| SIPS   | 13,616 | 13,628 |
| CAARMS | 13,284 | 13,296 |

A frequency is needed only for symptoms with a severity above 0.

## Visits

- In the order of the schedule. A conversion visit is placed by its date, after a visit of the same day.
- Planned visits without ratings are shown as gaps, up to the last visit with ratings. The reason is the one recorded in the first form.
- One column per visit, whatever the time between them. The study day is in the header.

## Open points for the PIs

1. Are these the intended groups of the SIPS and CAARMS totals? Above all: erotomanic ideas (7) count towards P3 grandiosity.
2. Of 91 subjects with a recorded conversion, 59 have a visit at which the PSYCHS finds a psychosis for the first time. The tab shows both
   as recorded.
3. Two subjects have a later visit at which the form no longer counts an earlier psychosis (`ac1` goes from 1 back to 0).
