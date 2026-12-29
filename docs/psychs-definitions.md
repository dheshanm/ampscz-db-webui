# How the PSYCHS tab and the summaries read the PSYCHS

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

## Symptoms P1 to P15

The SIPS has its own P1 to P5, which are not those of the PSYCHS. Which symptom counts towards which item is under "Totals of the past
month" below.

| PSYCHS | Shown as                   | Title in the form                                                 | SIPS item                     | CAARMS item                 |
| ------ | -------------------------- | ----------------------------------------------------------------- | ----------------------------- | --------------------------- |
| P1     | Unusual thoughts           | Unusual Thoughts and Experiences                                  | P1 Unusual thought content    | UTC Unusual thought content |
| P2     | Suspiciousness             | Suspiciousness/Paranoia, Including Persecutory Ideas of Reference | P2 Suspiciousness             | NBI Non-bizarre ideas       |
| P3     | Somatic ideas              | Unusual Somatic Ideas                                             | P1 Unusual thought content    | NBI Non-bizarre ideas       |
| P4     | Ideas of guilt             | Ideas of Guilt                                                    | P1 Unusual thought content    | NBI Non-bizarre ideas       |
| P5     | Jealous ideas              | Jealous Ideas                                                     | P1 Unusual thought content    | NBI Non-bizarre ideas       |
| P6     | Religious ideas            | Unusual Religious Ideas                                           | P1 Unusual thought content    | NBI Non-bizarre ideas       |
| P7     | Erotomanic ideas           | Erotomanic Ideas                                                  | P3 Grandiose ideas            | NBI Non-bizarre ideas       |
| P8     | Grandiosity                | Grandiosity                                                       | P3 Grandiose ideas            | NBI Non-bizarre ideas       |
| P9     | Auditory                   | Auditory Perceptual Abnormalities                                 | P4 Perceptual abnormalities   | PA Perceptual abnormalities |
| P10    | Visual                     | Visual Perceptual Abnormalities                                   | P4 Perceptual abnormalities   | PA Perceptual abnormalities |
| P11    | Olfactory                  | Olfactory Perceptual Abnormalities                                | P4 Perceptual abnormalities   | PA Perceptual abnormalities |
| P12    | Gustatory                  | Gustatory Perceptual Abnormalities                                | P4 Perceptual abnormalities   | PA Perceptual abnormalities |
| P13    | Tactile                    | Tactile Perceptual Abnormalities                                  | P4 Perceptual abnormalities   | PA Perceptual abnormalities |
| P14    | Somatic                    | Somatic Perceptual Abnormalities                                  | P4 Perceptual abnormalities   | PA Perceptual abnormalities |
| P15    | Disorganized communication | Disorganized Communication Expression                             | P5 Disorganized communication | DS Disorganized speech      |

## Principles

1. **The past month is what is compared across visits**, because it is the only time frame asked at all of them. If a symptom was higher
   since the previous visit, the cell says so (max 5). That is the case in about 11% of the follow-up visits.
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

The groups and the rules are those published by the authors of the PSYCHS: Woods et al., Development of the PSYCHS, Early Intervention in
Psychiatry 2024;18(4):255–272, [doi:10.1111/eip.13457](https://doi.org/10.1111/eip.13457), Table 1 and sections 3.1.7 to 3.1.9. Table 1 of
the [PSYCHS Manual for Interviewers](https://zenodo.org/records/10127399) (2023-08-29) has the same groups. Erotomanic ideas (7) count
towards P3 of the SIPS because the SIPS rated them there; the PSYCHS made them a symptom of their own. The paper calls the items of the
CAARMS P1 to P4. The app shows UTC, NBI, PA and DS instead, so that they are not taken for those of the SIPS.

The totals are computed from the ratings, because `forms_derived.calculated_outcomes` had no row for about 1,100 completely rated visits. On
2026-12-29, of the visits that have both, these agreed:

| Score  | Agree  | Of     |
| ------ | ------ | ------ |
| PSYCHS | 13,616 | 13,628 |
| SIPS   | 13,616 | 13,628 |
| CAARMS | 13,284 | 13,296 |

A frequency is needed only for symptoms with a severity above 0.

In the tab, the SIPS and CAARMS totals open to their items. A cell links to the symptom that decides the item, the first one if several are
equal. Items of the CAARMS have a bar instead of a shade, because the shades stand for severities from 0 to 6.

The tab charts all three above each other, or one of them. They are never on one axis, not even as percentages: hardly anyone gets above half
of the PSYCHS range, so that it would always look milder than the others. They can move in opposite directions: between two visits of CHR
participants they did in 25% of the cases (2,224 of 9,049, on 2026-12-29).

## Criteria

All are read from the form's own results. Of those with four variables, each stands for a phase: progression, persistence, partial
remission, full remission.

| Criterion                        | Overall       | By symptom                              |
| -------------------------------- | ------------- | --------------------------------------- |
| Psychosis                        | `ac1`         | `a6` (screening), `c6` and `c6a`        |
| SIPS BIPS                        | `ac9`–`ac12`  | `d8`, `d9`, `d14`, `d16`; ever: `d3`    |
| SIPS APSS                        | `ac15`–`ac18` | `d22`, `d23`, `d28`, `d30`; ever: `d17` |
| SIPS GRD                         | `ac21`–`ac24` | –                                       |
| DSM-5 attenuated psychosis       | `ac32`        | –                                       |
| CAARMS UHR (screening)           | `ac7`         | –                                       |
| CAARMS BLIPS (screening)         | `ac2`         | `b5`                                    |
| CAARMS attenuated, by frequency  | `ac3`         | `b6`                                    |
| CAARMS attenuated, by intensity  | `ac4`         | `b19`                                   |
| CAARMS vulnerability (screening) | `ac6`         | –                                       |

- **"After psychosis" instead of "Not met":** once the criteria for a psychosis are met, the form sets all others to 0 without looking at
  them.
- **"Not determined":** something the form needs is missing. By symptom, also if it once had the syndrome but none of the four phases is
  met; so far these are mostly attenuated symptoms that are now rated 6.
- **The symptoms named for a phase are those in that phase.** Others can be in another one: a visit in progression can have a second symptom
  in persistence.
- **Of a single symptom, a psychosis is only "Met" or "Met earlier".** The tab doesn't tell "first" from "again" there.

## Visits

- In the order of the schedule. A conversion visit is placed by its date, after a visit of the same day.
- Planned visits without ratings are shown as gaps, up to the last visit with ratings. The reason is the one recorded in the first form.
- One column per visit, whatever the time between them. The study day is in the header.

## Summary above the forms

- Both forms of a visit have the same summary, of the whole interview. Links to the form that isn't open go there.
- There is none if nothing is rated at the visit.
- **"Compare with"** starts on the last earlier visit with ratings, in the order above. It can be a conversion visit, or more than one
  planned visit back. The other choice is the first visit with ratings, normally the screening. Status, totals, bars and criteria all
  follow it. It holds until the page is reloaded.
- The grey bar behind a symptom is its severity at that earlier visit. "Was 4" is only written if it changed.
- A red triangle up means worse than at that visit, a green one down better.
- The line next to a total shows it at all visits, from the first to the last one with ratings, also those after this visit. It breaks at
  visits without a total. Visits are evenly spaced. Each total has its own scale, up to at least a third of its range: a few
  points must not look like a swing.
- The tick beyond a bar (max 5) is the highest severity since the previous visit; at screening, the highest ever.

## Open points for the PIs

1. Of 91 subjects with a recorded conversion, 59 have a visit at which the PSYCHS finds a psychosis for the first time. The tab shows both
   as recorded.
2. Two subjects have a later visit at which the form no longer counts an earlier psychosis (`ac1` goes from 1 back to 0).
3. Are the plain-language explanations in the tooltips right? They are in `lib/psychs/catalog.ts` (`text` of symptoms, criteria and totals,
   `SYMPTOM_GROUP_TEXTS`, `STATUS_DETAILS`, `TERMS`). Those of the symptoms follow the questions that the form asks.
