# Where the dose-equivalence tables come from

Provenance audit of the dose-equivalence tables. Written 2026-12-24. It is the evidence for a set of
proposed changes, listed at the end.

Before this audit none of the five tables carried a citation; the main antipsychotic table was
commented `# Antipsychotic medication equivalent doses to ?`.

**The live record is the data, not this document.** Every factor now lives in `lib/equivalents/*.json`
(mirrored to `ampscz-formsdb/formsdb/equivalents/`), each entry carrying its own source id, status,
note and published alternatives, with the citations in `sources.json`. Both repos read those files,
`pnpm equivalents:check` fails if the two copies diverge, and `/equivalents` in the web UI renders
them for review. This document explains how the numbers were traced and what is still open; where the
two disagree, the JSON is what runs.

**No equivalence value has been changed.** Everything held in the list at the end is waiting on the
PIs and the pharmacologist. What has shipped is the apparatus around the numbers, all on 2026-12-24:

- Constants extracted to cited JSON data files; `constants.py` and `medication-equivalents.ts`
  became loaders, with `pnpm equivalents:check` guarding the two copies.
- `/equivalents` review page: every factor with its source, the published alternatives beside it, a
  status filter, a defects panel and a coverage panel.
- Antidepressant exposure wired up in the web UI (section 5), and `matprotiline` → `maprotiline`,
  a verified no-op.
- The orphan `public.data_dictionary` dropped (section 7).

## 0. Verification against the printed sources, 2026-12-28

Everything below section 0 was written on 2026-12-24 **without the papers in hand** — it traced
values from memory and from the web. Eleven of the referenced PDFs are now in `scratch/references/`
(see the README there for the file-to-source map), and every antipsychotic value has been read
against its printed table. Where this section and a later one disagree, **this section is right**;
the later text has been corrected in place where it was simply wrong, and left where it still holds.

No equivalence value was changed. What changed is `status`, `note`, `alternatives`, the citations,
and a new per-entry `verified` block naming the table and page a number was read from.

### What the papers overturned

1. **The "Davis-derived" first-generation block is not Davis.** Leucht 2015 Table 2 reproduces the
   Davis 1974 chlorpromazine column verbatim, and it matches none of our six values: fluphenazine
   1.2 (we use 2), perphenazine 8.9 (8), trifluoperazine 2.8 (5), thiothixene 5.2 (4), thioridazine
   95.3 (100); pimozide is absent from Davis entirely. Five of the six were marked `verified`.
   On checking, four turn out to be sourceable after all — to **Maudsley Table 1.4** (fluphenazine,
   pimozide, trifluoperazine), **Gardner 2010** (fluphenazine) and the **DDD method** (thioridazine)
   — and **perphenazine 8 and thiothixene 4 match nothing published**. The citation also carried
   PMID 4160838, which is a Lancet paper on diuretic therapy in hepatic cirrhosis. Davis 1974 is
   PMID 4156792, doi 10.1016/0022-3956(74)90071-5.

2. **The Leucht table does *not* reuse oral factors for injectables.** Every LAI row there carries
   the boilerplate "carrying the oral drug's per-mg factor. No published scheme does this" — and it
   is false of that table: olanzapine oral 0.41727 against LAI 0.31972, risperidone 1.01118 against
   2.42396, fluphenazine 1.0 against 4.63634. All of them reproduce their sources exactly
   (risperidone LAI = 6.33 / (36.56/14); olanzapine LAI = 6.33 / (277.18/14); haloperidol and
   fluphenazine decanoate from Gardner Table 3). The claim *is* true of the chlorpromazine table,
   where every LAI does repeat its oral value. The genuine open question is narrower: **Leucht
   divides an injection by the interval in days** (paliperidone palmitate excepted, which uses
   Gopal's 12.5), **while the pipeline divides by 30.4375.**

3. **The aripiprazole LAI swap is now demonstrable, not inferred.** Leucht 2020 Table 1 gives
   lauroxil ED95 462.63 mg/4 weeks: 462.63/28 = 16.5225 mg/day and 6.33/16.5225 = **0.38311**, which
   is the value sitting on med_id 547 (Maintena). Rothe 2018 Table 2 gives Maintena an olanzapine-1 mg
   equivalent of 0.95: (1/0.95) x 0.417271 = **0.43923**, the value sitting on 723 (lauroxil). Two
   independent papers, five decimals, and the `source` fields are already correct — only the values
   are transposed. Leucht 2020 contains no aripiprazole monohydrate at all.

4. **Davis & Chen 2004 does not contain the fluphenazine 6.25 mg/day attributed to it.** The string
   "6.25" occurs nowhere in the paper; its fluphenazine figure is a near-maximal effective dose of
   `<6.9 mg/d` with no ED50 estimated. The paper publishes no equivalence table at all, does not
   cite Davis 1974, and argues explicitly against the linear mg-ratio use an equivalence table makes.

5. **ICSAD was being rescaled two ways at once.** Gardner 2010 and ICSAD-2 publish their own
   chlorpromazine ratio (600 mg CPZ = 20 mg olanzapine), so the conversion to this project's scale is
   **divide by 6**. Six newer drugs were instead divided by 4 to preserve our olanzapine-5 anchor,
   and the rest by 6. All ICSAD alternatives are now on the divide-by-6 convention. The consequence
   is worth stating to reviewers: on their own ratio the consensus surveys put olanzapine at 3.33 per
   100 mg chlorpromazine where this table's anchor says 5.

6. **Three Maudsley attributions do not hold against the 13th edition**, the only one held. It prints
   **cariprazine 3 mg** (halving to 1.5, against ICSAD-2's 1.0 on the divide-by-6 convention of
   point 5 — so our 0.75 sits below both, and the note claiming an exact Maudsley match was wrong);
   it contains **no lumateperone at all**; and
   **Table 1.5 declares no anchor** — olanzapine 10 is an ordinary row. Halving Table 1.5 is still
   right, but it is justified by the book's prose ("100 mg chlorpromazine is equivalent to 1.5 mg
   risperidone", against Table 1.5's risperidone 3 mg), not by an olanzapine anchor. Table 1.4 is
   already chlorpromazine-anchored and is not halved. The Maudsley's own benzodiazepine table (3.24,
   p. 378) traces to Schweizer 1998, not Ashton.

7. **Several notes contradicted their own `source` field.** Intramuscular rows credited to "Gardner
   2010's short-acting-injectable column" while sourced to the DDD paper are in fact
   haloperidol-parenteral-DDD / drug-parenteral-DDD: aripiprazole IM 8/15, droperidol IM 8/2.5 = 3.2.
   Droperidol is not in Gardner's Table 2 at all.

8. **Two things called unsourced now have a published value.** ICSAD-2 Table 3 gives paliperidone
   palmitate 3-monthly at 525 mg paliperidone (819 mg ester) per 90 days, and publishes a complete,
   internally consistent LAI scheme that is the strongest candidate answer to the LAI design question.

### What the papers confirmed

- **Woods 2003 Table 1 (p. 665) is exact** on all six published values. But Woods has no amisulpride
  and no paliperidone row (paliperidone was approved three years later), so those two attributions
  were wrong; paliperidone 2 turns out to match ICSAD-2 and the DDD method exactly. Woods states that
  no fixed-dose clozapine studies existed, so the clozapine 50 mg often credited to him is his
  citation of the APA 1997 guideline.
- **The benzodiazepine table is the soundest of the four.** All 19 Ashton values are exact against the
  live table, all eleven Borrelli alternatives are exact (its Table 1 is already on a diazepam 5 mg
  basis, so no conversion was needed), and all VA/DoD alternatives are exact against Brunner 2025
  Appendix 2 Table 6. Nothing in it is a transcription error.
- Every remaining Leucht-table value reproduces its cited source, to the precision the source prints.

### Caveats the sources state that the tables did not carry

- Leucht 2014's chlorpromazine column is **derived, not measured**, from Davis's 1.6 mg haloperidol
  per 100 mg CPZ, and the authors write that "Woods assumed that 2 mg haloperidol corresponds to 100
  mg chlorpromazine, which was based on an APA guideline statement and not empirical evidence". Our
  two antipsychotic tables sit on opposite sides of that. Across methods the single most-used
  conversion spans **1.6 to 2.67 mg haloperidol per 100 mg chlorpromazine**.
- **Leucht 2020's haloperidol anchor rests on one 199-patient trial** with a bell-shaped curve, and
  the paper carries no certainty grading of any kind.
- **Every source excludes first-episode patients.** Leucht notes 2-3 mg/day haloperidol suffices in
  first episode; ICSAD-1's adjustment table gives **-30% for first episode (<6 months treatment)**.
  For a CHR cohort this is the most consequential caveat on the page.
- **Leucht 2016 uses promazine as its worked example of the DDD method failing** — and promazine is
  one of the drugs this project takes from it.
- ICSAD-1 reached consensus on 46% of short-acting injectables and **ICSAD-2 on none**; its authors
  call those estimates "imprecise and unreliable". Gardner also recommends **-20% for IM versus oral**.

### Published typos, recorded so nobody "corrects" a correct transcription

Leucht 2020's abstract prints the lauroxil risperidone-equivalent as **264** where Table 1 prints
**2.64**; its olanzapine negative-symptom olanzapine-equivalent of 0.09 does not reconcile with
6.47/15.17 = 0.43. ICSAD-1's oxypertine versus-olanzapine ratio is printed 0.83 for 0.083. Leucht
2014 prints lurasidone as "5,33". Leucht 2016's oxypertine minimum-effective-dose cell is spurious.

## 0b. Round 2, 2026-12-28: benzodiazepines, antidepressants, and evidence for every comparison

Round 1 (section 0) checked the antipsychotic tables against PDFs but checked the other two against
*web copies*, and left two sources unchecked entirely. Six more PDFs and a dated WHO ATC/DDD
snapshot closed that. **Every published alternative now carries a `verified` block** naming the
source, the locus and the date — **259** of them, alongside **95 of the 131 table entries** and
**14 of the 25 pending candidates**. The entries without one are the `unsourced` and `defect` rows,
which point at the `unknown` source precisely because no source prints their value. Again, no
equivalence value changed.

### WHO DDD became verifiable, and all 128 figures are exact

The ATC/DDD index is a living database with no edition, which is why it had never been checked. A
dated scrape of it (`WHO ATC-DDD 2026-04-25.csv`, from https://github.com/fabkury/atcd) is a fixed,
reproducible artifact, so each figure now carries an **ATC code and the snapshot date** instead of a
page. All 38 chlorpromazine-table alternatives, 41 Leucht-table, 24 antidepressant and 19
benzodiazepine alternatives, and all 6 pending antidepressant candidates, reproduce exactly.

One trap worth recording: the index mixes units. It stores 22 of the drugs we use in **grams**
(chlorpromazine, clozapine, quetiapine, bupropion, trazodone and venlafaxine among them) and the rest
in milligrams. Ignoring `uom` makes those 22 look 1000x wrong.

### What the current index showed that Leucht 2016 could not

The antipsychotic tabs used to compare against the WHO index only through **Leucht 2016**, which
reprints it as it stood that year: 19 of the 43 chlorpromazine-table entries had a DDD comparison and
the Leucht table had no comparison of any kind. Every entry with a usable DDD now has its own WHO
row, so a missing row means WHO publishes nothing that applies: aripiprazole lauroxil, the asenapine
patch, lumateperone, oral droperidol and the amitriptyline-perphenazine combination.

The reference is the oral DDD (chlorpromazine 300 mg, haloperidol 8 mg), with one exception: an acute
injection on the chlorpromazine table is compared with chlorpromazine's own **parenteral** DDD, 100
mg. Depot DDDs are already mg/day (WHO divides the recommended dose by the dosing interval).

- **Three oral drugs have had a DDD assigned since 2016**, and two of them are drugs whose value in
  the chlorpromazine table matches no source. Per 100 mg chlorpromazine: **cariprazine** 3 mg gives
  1.0, the same as ICSAD-2 (ours is 0.75); **iloperidone** 18 mg gives 6.0, the same as the Maudsley
  halved (ours is 4); **brexpiprazole** 3 mg gives 1.0, the same as ours.
- **Aripiprazole's depot now has its own DDD, 13.3 mg.** Leucht 2016 prints a single parenteral
  figure of 15, and a note on the Leucht table said WHO gives the depot the oral DDD. Corrected.
- **Injectable droperidol's 3.2 is an antiemetic dose.** It does match its source (haloperidol 8 /
  droperidol 2.5), so it stays `verified`, but the WHO guidelines state that "the DDD for parenteral
  droperidol is based on treatment of post-operative nausea and vomiting", where the rest of the
  group is based on psychosis. It is not an antipsychotic equivalence, and its note now says so.
- **Mesoridazine and triflupromazine do have published values.** Both were pending as "no value
  located in the sources checked". Per 100 mg chlorpromazine, mesoridazine is 66.7 (DDD), 55.3
  (Davis 1974) or 50 (Gardner 2010), and triflupromazine 33.3, 28.4 or 16.7. The Davis figures are
  read from Leucht 2015 Table 2, which reprints them. Both stay pending: the drugs are withdrawn, and
  the sources disagree by 1.3x and 2x.

Everything else agrees: wherever Leucht 2016 and the current index both give a figure we show, it is
the same figure. None of this makes the DDD a better equivalence measure (section 8). It is a weak
check with wide coverage, useful for noticing a value that has drifted from every source.

### The Ashton "2007 revision" fingerprint was wrong

Section 4 below claims eszopiclone "appears only in the revision", offering it as one of three
fingerprints pinning our values to the April 2007 table. The circulated manual PDF dates itself
**"Revised August 2002"**, carries **no revision note on Table 1**, and already lists **eszopiclone,
approved December 2004**. The printed date does not tell you which table you have.

What does distinguish them is the footnote: the web page says the equivalents rest on clinical
experience *"during switch-over to diazepam at start of withdrawal programs"*, wording the
2002-dated manual lacks. The other two fingerprints (the midpoint rule on exactly three ranged
drugs, and the lorazepam 0.5 / alprazolam 0.25 / clonazepam 0.25 / triazolam 0.25 / quazepam 10
combination) still hold. All 19 values are identical in both texts, so nothing moved — and the
manual PDF is a *weaker* citation than the web page, not a stronger one, so the loci stay on the page.

### Inada holds two anchors in one table, and the paper never bridges them

Inada 2015 Table 6, "Dose equivalence of anxiolytics, sedatives and hypnotics", is a single captioned
table containing **two independently alphabetised blocks with no sub-headings and no dividing rule**:
anxiolytics against **diazepam 5 mg**, sedatives and hypnotics against **nitrazepam 5 mg**. Both
anchors print "5", so the seam is invisible.

Our eszopiclone, zolpidem and zopiclone comparisons all come from the hypnotic block and were being
shown on a diazepam scale. **The paper nowhere asserts that nitrazepam 5 mg equals diazepam 5 mg**;
the two scales come from different trial literatures (insomnia vs anxiety). Those rows now say so.

### Inada also breaks the split on clonazepam

From the diazepam-anchored anxiolytic block, Inada gives **clonazepam 0.25** — matching Ashton
exactly, against VA/DoD's and Borrelli's 0.5. Clonazepam had the widest spread in the table and the
weight of sources ran against our value; it no longer does. Inada agrees with us on clobazam,
clorazepate and triazolam, and disagrees on alprazolam (0.8 against our 0.25 — a wider spread than
anything previously recorded), lorazepam (1.2 against 0.5), chlordiazepoxide (10 against 12.5),
oxazepam (15 against 10) and prazepam (12.5 against 7.5). All are now shown as alternatives.

### Furukawa is anchored to fluoxetine 20 mg, not 40

Our citalopram alternative of 40 is right, but the paper prints **20**, against a fluoxetine 20 mg/day
reference — half this project's basis. The old wording implied the paper printed 40. Usefully, the
same Table 1 reproduces **six Hayasaka values halved** (escitalopram 9, paroxetine 17, sertraline
49.3, venlafaxine 74.7, mirtazapine 25.5), independently corroborating them, and lists Hayasaka's
citalopram as not available — which is what that paper prints.

### Borrelli is a product-label scale, not a potency scale

Its equivalences come from each drug's **recommended total daily dose in the FDA product label**,
cross-checked against the modal value across 16 prior tables (Ashton among them). Shown beside
Ashton, the two are not measuring the same thing, and Borrelli partly re-expresses Ashton rather
than testing it. All 12 values are exact, and its Table 1 is already on a diazepam 5 mg basis, so no
conversion was needed.

### Two corrections to how Brunner is cited

Its main article calls the dose table **Appendix B** throughout; "Appendix 2" is only the
supplementary file's own heading, and the table is not in the main PDF at all. And the guideline
cites Ashton **twice** — the 2002 manual and the April 2007 Equivalence Table — so its column headed
"Ashton manual (2002)" may carry 2007 values: the same conflation untangled above. Its own framing
is the strongest caveat on this page: equivalents "were initially based on patient perception", and
"no precise strategies for conversion exist".

## Summary of the five tables

| Table | Basis | Consumed by | Source identified |
| --- | --- | --- | --- |
| `med_idx_drug_equivalent_dose` ("standard") | haloperidol 50 = a chlorpromazine-100 table × 25 | `ap_hal_eq_mg_*` | **Composite — four sources, two incompatible scales** |
| `med_idx_drug_equivalent_dose_leucht` | × mg → haloperidol mg | `ap_hal_eq_mg_*_leucht` | Leucht's conversion spreadsheet (five methods) |
| `benzodiazepine_diazepam_5mg_drug_equivalent_dose` | diazepam 5 mg | `bzd_eq_mg_*` | Ashton table, 2007 revision |
| `antidepressant_fluoxetine_40mg_drug_equivalent_dose` | fluoxetine 40 mg | antidepressant exposure in the web UI; nothing in the pipeline | Hayasaka et al. 2015 |
| `drug_equivalent_dose` (pericyazine, sulpiride) | chlorpromazine scale | **nothing — dead code** | Maudsley Table 1.4 |

## 1. The "standard" antipsychotic table

Stored value `V` is used as `haloperidol_mg = dose_mg × 50 / V`. Dividing `V` by 25 gives the mg
equivalent to 100 mg/day chlorpromazine, which is how the numbers are discussed below.

It is a patchwork:

| Block | Source |
| --- | --- |
| risperidone 2, olanzapine 5, quetiapine 75, ziprasidone 60, aripiprazole 7.5, haloperidol 2, chlorpromazine 100 | **Woods SW. J Clin Psychiatry 2003;64:663–7** — exact match on every value |
| fluphenazine 2, perphenazine 8, pimozide 2, trifluoperazine 5, thiothixene 4, thioridazine 100 | **Superseded — see section 0.1.** Attributed here to a Davis-derived textbook list; none of the six matches Davis 1974 as printed. |
| asenapine 5, brexpiprazole 1, cariprazine 0.75, iloperidone 4, lurasidone 60, lumateperone 21 | Maudsley Table 1.5 / ICSAD-2 — **both anchored to olanzapine, not chlorpromazine** |
| pericyazine 10, sulpiride 200 (the unused dict) | Maudsley Prescribing Guidelines Table 1.4, verbatim |

A Woods 2003 core is lineage rather than accident: Woods is a NAPLS/AMP-SCZ investigator and NAPLS-2
used his table (Woods et al. Schizophr Res 2013;148:99–104). The published AMP-SCZ design papers
specify no antipsychotic exposure variable and cite no conversion table, so there is no protocol
value to defer to.

### The scale seam

Maudsley Table 1.5 and ICSAD-2 are anchored to olanzapine (10 mg and 20 mg respectively), while this
table is anchored to chlorpromazine 100 ≡ olanzapine 5. Newer agents were rescaled inconsistently
when they were copied across:

The ICSAD-2 column below was rewritten on 2026-12-28 onto the **divide-by-6** convention of section
0.5 (the surveys' own chlorpromazine ratio, 600 mg ≡ olanzapine 20 mg), which is what the live JSON
carries. It previously showed divide-by-4 figures, 1.5× these, and so disagreed with the data files.

| Drug | Ours | Maudsley T1.5 ÷2 | ICSAD-2 ÷6 | Verdict |
| --- | --- | --- | --- | --- |
| aripiprazole | 7.5 | 7.5 | 5 | matches Maudsley; ICSAD-2 is stronger on its own ratio |
| asenapine | 5 | 5 | 3.33 | matches Maudsley; same seam |
| brexpiprazole | 1 | 1 | 0.67 | matches Maudsley; same seam |
| cariprazine | 0.75 | **1.5** | **1.0** | **matches neither, and is weaker than both** — see section 0.6 |
| iloperidone | 4 | 6 | 3.33 | matches neither (ICSAD-2 confidence "Low"); **no subject in the cohort** |
| **lurasidone** | **60** | 40 | 20 | **too weak**; 60 is the un-halved olanzapine-10 value. 28 subjects — the most-used disputed antipsychotic |
| **lumateperone** | **21** | *absent* | **7.0** | **3× too weak** against the only published value |

Lumateperone is the clean defect, though not for the reason first given here: the Maudsley 13th
edition contains no lumateperone at all (section 0.6), so **ICSAD-2's 7.0 is the sole published value
on this scale**, and ICSAD-2 itself rates it Low confidence. Ours is three times weaker, not two.
Cross-check within our own code: the standard factor is 50/525 = 0.095 against Leucht's 0.182, a
ratio of 1.9, while olanzapine's two factors agree within 4%. The ED95 estimate (Furukawa et al.
eClinicalMedicine 2026;94:103847) gives ~11 on this scale, between the two.

~~Cariprazine is **not** a bug — 0.75 is exactly Maudsley's value.~~ **Wrong, see section 0.6.** The
Maudsley 13th edition prints cariprazine 3 mg, which halves to 1.5; ICSAD-2 gives 1.0 on the
divide-by-6 convention. Our 0.75 matches neither and is weaker than both. 11 subjects.

### Unsourced or outlying values

- **amisulpride 75** — found in no published source (Gardner 2010: 116.3, DDD: 133, Maudsley: 200).
  It is identical to this table's quetiapine value, which suggests a copy. 8 subjects, mostly at
  non-US sites.
- **droperidol 4** — no source gives 4 (Gardner 1.67, Leucht SAI 0.83). Droperidol has no oral
  maintenance role; consider excluding it from a maintenance-exposure measure.
- **clozapine 100** — equals the DDD-derived value and nothing else. Gardner gives 66.7; ED95 and
  minimum-effective-dose methods imply 180–200 on this scale. Woods could not derive a clozapine
  value (no fixed-dose studies), so the widely repeated "Woods = 50" is unverified.
- **quetiapine 75, ziprasidone 60** — correct per Woods, but Woods is now ~2× more potent than
  ICSAD-1, ICSAD-2 and DDD for both. Defensible for NAPLS/PRONIA comparability; should be labelled.
- **risperidone 2** — ICSAD-2 and Gardner both say 1.0.

## 2. The "Leucht" antipsychotic table

Not a paper. It is **Leucht's own conversion spreadsheet** (`Antipsychotic dose conversion
calculator.xls`, Leucht, notes by Siafis, last saved 2021-01-03; the cfdm.de URL now 404s, recovered
via the Internet Archive). All 44 values reproduce from it to five decimals, as
`olanzapine-units-per-mg × 0.417271`.

It mixes five methods, which this column silently inherits:

| Method | Source | Supplies |
| --- | --- | --- |
| ED95 dose-response | Leucht et al. Am J Psychiatry 2020;177:342–53 | most SGAs |
| Minimum effective dose | Leucht et al. Schizophr Bull 2014;40:314–26 | clozapine |
| MED for LAIs | Rothe, Heres, Leucht. Schizophr Res 2018;193:23–8 | Perseris, Maintena |
| Classical mean dose | Leucht et al. Schizophr Bull 2015;41:1397–1402 | amisulpride, chlorpromazine |
| Expert consensus | Gardner et al. Am J Psychiatry 2010;167:686–93 | FGAs, nearly all IM entries |

Two further values come from spreadsheet cell notes: fluphenazine's ED95 is Davis & Chen 2004, and
lumateperone and the asenapine patch are unpublished Siafis dose-response meta-analyses.

So the round IM numbers (0.5, 0.25, 1) are Gardner's consensus column, not invented. The UI label
"Leucht" is the inaccurate part.

### Confirmed defect: the two aripiprazole LAIs are swapped

Leucht 2020 gives aripiprazole lauroxil ED95 = 463 mg/4 weeks → 463/28 = 16.54 mg/day →
6.3/16.54 = **0.381**. And 0.43923 back-solves to ~402 mg/4 weeks, i.e. Maintena's 400 mg.

| med_id | Drug | Has | Should have |
| --- | --- | --- | --- |
| 547 | aripiprazole LAI / Abilify Maintena | 0.38311 | **0.43923** |
| 723 | aripiprazole lauroxil LAI / Aristada | 0.43923 | **0.38311** |

Three subjects are on Maintena.

### Smaller mismatches

- fluphenazine oral `1` → **the 6.25 mg/d is not in Davis & Chen 2004 at all (section 0.4)**; the
  entry is now marked unsourced. Treating fluphenazine as a second exact anchor is wrong regardless.
- prochlorperazine IM `0.23` → Gardner's IM value is 0.227273; 0.23 is its oral olanzapine-unit figure.
- aripiprazole IM `0.53` → 0.533333.
- paliperidone palmitate 3-monthly `0.56532` is **not published**; it is PP1M × 6/7, an in-house
  derivation with a sound rationale (PP3M is dosed at 3.5× the PP1M dose per 3 months) that should
  be commented as such.

## 3. Long-acting injectables: the largest structural problem

**Corrected, see section 0.2: only the chlorpromazine table does this.** The Leucht table's LAI
factors are all distinct and separately sourced. For the chlorpromazine table the following holds —
it gives LAIs the same per-mg factor as the oral drug, and no published scheme does this; each
uses a *different* factor for the depot, applied to mg/day (injection ÷ interval in days). Published
depot-to-oral factor ratios run from 0.70× (aripiprazole lauroxil, Leucht 2020) to 10× (fluphenazine
decanoate, Leucht 2016).

Even with correct interval division, using the oral factor understates LAI exposure by 20–85%.

Leucht's sheet also requires **PP1M to be divided by 12.5, not by the injection interval** (Gopal et
al. Curr Med Res Opin 2010;26:377–87). The pipeline's ÷30.4375 would understate PP1M by 2.4×. No
subject is on PP1M today, so this is latent.

Other latent traps: US labels dose paliperidone palmitate in mg ester, most other countries in mg
paliperidone equivalent (factor 1.56); aripiprazole lauroxil is labelled as the prodrug (882 mg =
600 mg aripiprazole) and differs 1.67× per mg from the monohydrate; olanzapine pamoate needs separate
q2wk and q4wk factors (non-proportional, ~48% apart).

### What is actually in the data

Four of the five LAI records in the cohort are wrong by 10–100× through data entry, which dwarfs
every coefficient error above:

| Record | Recorded | Computed daily dose | Should be |
| --- | --- | --- | --- |
| Maintena 400 mg, `med_use`=2, freq **100**/month | — | **1314 mg/day** | ~13 |
| Maintena 300 mg and 720 mg, `med_use`=**1** | daily use | **300 / 720 mg/day** | ~11 / ~26 |
| Perseris 75 mg, `med_use`=**1** | daily use | **75 mg/day** | ~2.5 |
| Asimtufii 17.14 (site pre-divided 960/56), freq **0** | — | **0 mg/day** | ~17 |

## 4. The benzodiazepine table

**Ashton CH. Benzodiazepines: How They Work and How to Withdraw (The Ashton Manual). Newcastle
University, 2002; Benzodiazepine Equivalence Table revised April 2007**, https://www.benzo.org.uk/bzequiv.htm
— halved to a 5 mg diazepam basis, with published ranges collapsed to their midpoint. All 19 values
match digit for digit; **there is no transcription error in this table.**

~~Three fingerprints pin it to the 2007 revision rather than the 2002 book: eszopiclone (approved Dec
2004) appears only in the revision;~~ **The eszopiclone fingerprint does not hold — see section 0b.**
Two fingerprints still do: the midpoint rule is applied to exactly the three ranged drugs
(flurazepam 15–30 → 11.25, estazolam 1–2 → 0.75, prazepam 10–20 → 7.5); and the Ashton-specific
combination of lorazepam 0.5, alprazolam 0.25, clonazepam 0.25, triazolam 0.25, quazepam 10 occurs
in no other table.

The question is not accuracy but whether Ashton is the right source. Its own header says the values
are *"firmly based on clinical experience during switch-over to diazepam at start of withdrawal
programs"* — a cross-tolerance substitution scale, not an acute-potency or occupancy equivalence.

**Ashton sits at the high-potency end for the four most-prescribed benzodiazepines.** Against VA/DoD
2021 and the Borrelli diazepam-milligram-equivalent algorithm (J Manag Care Spec Pharm
2022;28:58–68), Ashton assigns **2× the diazepam-equivalent** for alprazolam, clonazepam, lorazepam
and triazolam; 1.5× for oxazepam; 1.33× for temazepam; and **0.5× for quazepam**, i.e. in the
opposite direction. Cohort totals therefore run ~1.8–2× higher than under VA/DoD, and because the
direction is not uniform, between-subject rank order changes with each subject's drug mix. UK sources
(BNF, Maudsley, NHS SPS) agree with Ashton; US and Australian sources do not.

Clonazepam has the widest spread of any drug: 0.5 (Ashton) to 1 (VA/DoD, Borrelli, Brett) to 1–2
(Maudsley) to 8 (WHO DDD) mg per diazepam 10 mg. The DDD figure is an artefact — clonazepam is
classified N03AE01 (antiepileptics), so its DDD is an anticonvulsant dose. **Never use the DDD ratio
for clonazepam.** No clinical switching study or PET study adjudicates 0.5 vs 1.

**`eszopiclone: 1.5` is the weakest value in the table.** Eszopiclone is the active S-enantiomer of
racemic zopiclone, so ~2× the per-mg potency is expected; Ashton's zopiclone 15 / eszopiclone 3
implies **5×**. Inada & Inagaki 2015 (PMID 25601291) give eszopiclone 2.5 mg ≡ diazepam 5 mg — peer
reviewed, already on this basis, and agreeing exactly with Ashton for zolpidem and zopiclone.

### The commented-out entries

| Drug | Ashton ≡ diazepam 10 | Halved | Verdict |
| --- | --- | --- | --- |
| bromazepam | 5–6 | **2.75** | the midpoint rule already used elsewhere — enable |
| nitrazepam | 10 | **5** | enable (BNF, Maudsley, Brett, Inada all agree) |
| loprazolam | 1–2 | **0.75** | enable |
| lormetazepam | 1–2 | **0.75** | enable |

**The `0.45` bromazepam candidate matches no published source under any anchor.** It implies
bromazepam is ~11× more potent per mg than diazepam, putting it in alprazolam territory, whereas
every table puts it at ~1.7–2×. Discard it.

### Lemborexant is misclassified in REDCap

`291 lemborexant/Davvigo` is classed **BENZODIAZEPINE** in the dictionary, but lemborexant is a dual
orexin receptor antagonist with no GABA-A activity at all. The sibling drugs are classed elsewhere:
`758 suvorexant` is `OTHER` and `313 ramelteon` is `MISC. PSYCHOTROPIC`. Three similar non-GABAergic
hypnotics, three different classes, and the one that lands in the benzodiazepine class is the one
that most clearly does not belong. Three subjects. The only published lemborexant "equivalence" is a
back-calculated substitution ratio from an uncontrolled single-centre chart review (PMID 38868702);
a substitution ratio is not an equivalence. Keep it out of the mg scale, and add an explicit
exclusion list (lemborexant, suvorexant, daridorexant, ramelteon, buspirone, remimazolam) so none is
ever silently added.

### Z-drugs

Including them is defensible and has direct CHR-P precedent — Livingston et al. Schizophr Bull
2025;51:446–57 (PMID 38567823, OASIS/SLaM, n=567) folded zopiclone and zolpidem into benzodiazepine
exposure "due to their very similar pharmacological mechanism of action", and Z-drugs were 51% of all
exposures there. But practice is genuinely split, and the choice is load-bearing here: **18 of the
282 subjects with any BENZODIAZEPINE-class record have only Z-drugs**, so it decides `bzd_current`
and `bzd_history` for 6% of the exposed group. Livingston's own Z-drug sensitivity analysis flipped
one outcome. Recommend a Z-drug-only term alongside the pooled total rather than a silent pooling.

Worth noting for context: of 95 longitudinal CHR-P studies, only 16.8% report benzodiazepine exposure
at all, and no CHR-P or FEP cohort publishes a dose-based measure (Raballo et al. Eur
Neuropsychopharmacol 2025;93:58–65). This measure puts the project ahead of the field, not behind it.

### Additions with citable values

flunitrazepam 0.5 (1 subject), clotiazepam 10 (2 subjects), etizolam 1.0–1.5, midazolam oral 7.5
(with a ~40% oral bioavailability caveat; parenteral midazolam belongs in a separate acute term).

## 5. The antidepressant table (web UI only)

Used for the antidepressant exposure on the Medications tab. The pipeline doesn't use it:
`medication_derived` has no antidepressant dose columns, so `pnpm test:parity` can't check these values.

**Hayasaka Y, Purgato M, Magni LR, et al. Dose equivalents of antidepressants: evidence-based
recommendations from randomized controlled trials. J Affect Disord 2015;180:179–84.** PMID 25911132,
DOI 10.1016/j.jad.2015.03.021 — Table 1, primary-analysis column. **Checked against the paper on
2026-12-28: all 23 values exact.** The quality grades now carried per drug are the paper's own GRADE
column, not our inference.

- **`citalopram: 36` is unsourced**, and Furukawa's citable replacement is **20 mg on a fluoxetine-20
  basis, i.e. 40 on ours** (section 0b). Hayasaka lists citalopram `n.a.` in every column; the authors write
  "We found no study of amineptine, amisulpride, citalopram, milnacipran, nomifensine, phenelzine,
  pramipexole, tianeptine, or trimipramine" — so this is *no eligible trial*, not *no difference*. The
  only arithmetic reaching 36 is 2 × escitalopram 18. Furukawa et al. Lancet Psychiatry 2019;6:601–9
  Table 1 gives a citable **40**. Still open, and since the table is in use, 36 now counts for the 72
  subjects on citalopram.
- `maprotiline` was misspelled `matprotiline`, so its key could never match. Fixed 2026-12-24; the value
  118 is unchanged and nobody in the cohort takes it.
- Weak rows, now confirmed from the paper's own GRADE column: escitalopram 18, lofepramine 250.2,
  mianserin 101.1 and nortriptyline 100.9 are the four graded **low**, each resting on a single trial
  (n = 325, 122, 65, 205). Doxepin 140.1 is the only drug the authors call inconsistent — 93.2, 181.3
  and 196.3 across sensitivity analyses. **Duloxetine has a row but every cell is `n.a.`**;
  desvenlafaxine, vortioxetine, vilazodone and levomilnacipran do not appear in the paper at all.

Nine drugs in the current cohort have no value, which makes a total that includes them NA: duloxetine
(84 subjects), desvenlafaxine (66), vortioxetine (29), vilazodone (7), esketamine (2), and one subject
each on levomilnacipran, tranylcypromine, opipramol and amitriptyline + chlordiazepoxide. So does the
code for an antidepressant whose name is unknown (60). Most could only be filled from WHO defined daily
doses, which disagree with Hayasaka where both exist (amitriptyline 150 vs 122.3, trazodone 600 vs
401.4). They would need a `method` tag rather than being pooled into the same column.

Hayasaka pins equivalence at one point per drug — the mean achieved dose in flexible-dose trials. A
cumulative mg-day sum rescales that ratio linearly at every other dose, which the authors never
licensed; they call their own table "hypothesis-generating".

## 6. Coverage gaps, measured against the source REDCap metadata

Checked against `chrpharm_med1_name` in `forms.data_dictionary` (321 medications, verified identical
to `scratch/redcap_metadata.csv` after the 2026-12-24 reimport), not against observed records.
58 antipsychotics, 26 benzodiazepines.

**Fourteen antipsychotics have no factor in either table:** loxapine (150) and loxapine IM (151),
molindone (178), sertindole (409), chlorprothixene (248), methotrimeprazine (405), mesoridazine (406)
and mesoridazine IM (11), triflupromazine (410) and triflupromazine IM (13), **asenapine patch (729)**,
**xanomeline/trospium — Cobenfy (735)**, **aripiprazole LAI Asimtufii (761)** and **sulpiride (767)**.

No factor does not mean no published value. Mesoridazine and triflupromazine in particular have
three each (section 0b); what is missing is a choice between them.

**Five benzodiazepines have no key in the name-keyed table:** lemborexant (291, and it should stay
out), nitrazepam (737), bromazepam (738), flunitrazepam (739), clotiazepam (760).

**Asymmetric coverage** — switching the UI toggle changes who gets an NA, not just the magnitude:

- prochlorperazine (75), prochlorperazine IM (76), promazine (242): Leucht only.
- amitriptyline-perphenazine combination (110): standard only.

`lib/__tests__/medication-exposure.test.ts:511` asserts `medId: 75` yields `noEquivalent`, which
encodes the gap as intended behaviour.

**Wrong med_id.** Both tables carry `732: // asenapine patch/Secuado`. The dictionary says:

```
729, asenapine patch/Secuado_ANTIPSYCHOTIC_729
732, Puberty blockers_732
```

The factor sits on puberty blockers. It is inert only because 732 is `UNCATEGORIZED` and the lookup is
gated on `med_class = 'ANTIPSYCHOTIC'`. The same gate makes `538` (ziprasidone blinded, class
`SPECIAL CODE`) dead in both tables.

**Highest-value additions for an international cohort** (mg per 100 mg chlorpromazine; L16 = Leucht
2016 DDD÷3, G10 = Gardner 2010, Mds = Maudsley T1.4): zuclopenthixol oral (L16 10 / G10 8.33 / Mds 25),
flupentixol oral (2 / 1.67 / 3), both decanoates, sulpiride in the main table (267 / 133 / **200**),
levomepromazine (100 / 66.7), loxapine (33.3 / 10 — note the 3× disagreement), sertindole (5.33 /
3.33), zotepine (66.7 / 50).

Japanese sites, if any: the JSPRS table (Inagaki & Inada; Inada & Inagaki, Psychiatry Clin Neurosci
2015;69:440–7, updated 2022 at jsprs.org) is the authority for blonanserin (4), blonanserin patch (20),
levomepromazine (100), perospirone (8), zotepine (66) and timiperone (1.3). There is no independent
Korean table; Korean work imports the Japanese values.

**No published equivalent exists** for xanomeline/trospium (Cobenfy, 1 subject) — conceptually
incoherent, it has no D2 affinity — or olanzapine/samidorphan. Leave null.

## 7. The data dictionary: a false alarm, and an orphan table (now dropped)

**Correction.** An earlier version of this audit reported the loaded data dictionary as stale,
missing 40 medications. That was measured against **`public.data_dictionary`**, which turns out to be
an orphan: nothing reads it. The pipeline (`data.get_dictionary_choices`) and the web UI
(`lib/dictionary.ts`) both read **`forms.data_dictionary`**, and that table was already current —
`medication_data` holds names and classes for all 197 `med_id`s it contains, including the newest
ones, which it could only have obtained from a dictionary that already listed them.

There were two tables with the same name, 10 MB each, in different schemas:

| Table | Medications | Read by |
| --- | --- | --- |
| `forms.data_dictionary` | **321** | the Python and Rust importers, `data.get_dictionary_choices`, `lib/dictionary.ts` |
| `public.data_dictionary` (dropped) | 281 | **nothing** — every reference in either repo is `forms.` |

The reimport of 2026-12-24 was verified against the source CSV and is clean:

| Check | Result |
| --- | --- |
| medication ids vs `scratch/redcap_metadata.csv` | 321 = 321, **0 missing, 0 extra, 0 label differences** |
| fields / forms | 24,644 / 72 — matches the importer log |
| `med_id`s in `medication_data` that fail to map | **0** |
| values still carrying a formula-guard apostrophe | 0 across choices, branching logic, labels, validation |
| malformed choice segments (no comma) | 0 |
| radio/dropdown fields with an empty choice list | 0 |
| `field_order` after `TRUNCATE` + append | 24,644 values, 0–24,643, all distinct, no nulls |

That last one matters because `lib/dictionary.ts` orders the form view by `field_order` and warns that
physical row order is not insertion order; a truncate-and-reload is exactly where it could have been
lost.

### Dropped, 2026-12-24

`public.data_dictionary` was dropped from `ampscz_db`. What was checked first:

- **Zero readers, zero writers.** No reference to `public.data_dictionary` anywhere in
  ampscz-formsdb, ampscz-db-webui or **formsdb-rust**. The Rust importer that the v2 Airflow DAGs
  invoke (`crates/ampscz/src/import_data_dictionary.rs`) writes to `forms.data_dictionary` like the
  Python one, and nothing in that workspace names the `public` schema at all. Worth checking
  explicitly: a second importer is the likeliest way a duplicate table comes into being.
- **Backed up first**, with `pg_dump --table` to
  `ampscz-formsdb/data/backups/public_data_dictionary_2026-12-24.sql` (12 MB, 24,882 rows). That
  path is under the repo's gitignored `data/`, so the dump is on the box, not in git.
- **Afterwards:** `forms.data_dictionary` intact at 24,644 rows, `field_order` complete, 321
  medications; `/`, `/forms`, `/explore`, `/equivalents` and a subject's medications page all 200;
  unit tests and `test:parity` pass.

**One correction to an earlier claim in this document.** The old copy was *not* a strict subset of
the live one. That held for the medication choice list (281 of 321), but across the whole dictionary
it carried **249 `(field_name, form_name)` pairs that `forms.data_dictionary` no longer has** — 240
of them in `family_interview_for_genetic_studies_figs`, 4 each in `psychs_p9ac32_fu` and
`psychs_p9ac32_fu_hc`, and 1 in `psychs_p1p8`. They are field definitions from an older REDCap
export that no code reads. The backup is now the only place they exist.

Seven ids exist in the dictionary but have no records yet — `762` ciprofloxacin, `763` ketamine/Ketalar
(ANTIDEPRESSANT), `764` serdexmethylphenidate+dexmethylphenidate/Azstarys (STIMULANT), `765`
cefpodoxime, `766` sulfamethoxazole, **`767` sulpiride/Dolmatil (ANTIPSYCHOTIC)**, `768`
s-adenosyl methionine (ANTIDEPRESSANT).

`767` matters here: sulpiride is one of the two drugs in the dead `drug_equivalent_dose` dict
(5000, i.e. 200 mg per CPZ 100, which matches Maudsley Table 1.4 exactly). It has a `med_id` to attach
to, so that half of the dict can be folded into the main table. Pericyazine, the other half, has no
`med_id` in the dictionary at all and remains unusable.

## 8. Methodological caveats worth stating in any methods section

- **The field has moved off chlorpromazine.** Leucht's dose-response work anchors on risperidone,
  his methods papers on olanzapine, ICSAD-2 (McAdam et al. J Psychopharmacol 2023;37:982–91) on oral
  olanzapine 20 mg/day with no chlorpromazine reference at all.
- **DDD is not an equivalence method**, by its own authors: "the WHO stresses that DDDs are mainly a
  standardized measure of drug consumption, and their use as a measure of dose equivalence can
  therefore be misleading" (Leucht et al. Schizophr Bull 2016;42(S1):S90–4).
- **Non-linearity.** Dose-response curves are hyperbolic and plateau around 3–5 mg risperidone
  equivalents, so a linear mg scale over-weights high doses (Leucht et al. AJP 2020; Furukawa et al.
  eClinicalMedicine 2026).
- **The anchor is the weakest link.** Furukawa 2026 rates haloperidol's dose-response *very low*
  certainty and moves its ED95 from 6.3 to 12.4 mg/day — absolute totals would roughly double.
  Reporting in risperidone or olanzapine equivalents would remove that weak link; the current factors
  convert trivially (risperidone-eq = factor ÷ 1.01118, olanzapine-eq = factor ÷ 0.417271).
- **One scalar cannot serve efficacy and tolerability.** D2 partial agonists have small EPS odds
  ratios despite high occupancy (Siafis et al. Mol Psychiatry 2023;28:3267–77).
- **Route handling dominates the error budget** in pharmacoepidemiology: data cleaning changed total
  equivalent daily dose by 3% for oral initiators but 36% for LAI initiators (Hayes, Gomes, Tadrous.
  Front Pharmacol 2021;12:709349).

## Proposed changes, in priority order

Items marked **Done** have shipped; the date says when. Everything else is unapplied, and every
remaining P0 and P1 item changes a number, so they wait for the PIs and the pharmacologist and then
move together.

**P0 — correctness bugs**

1. Swap the two aripiprazole LAI factors in `med_idx_drug_equivalent_dose_leucht` (547 ↔ 723).
   **Confirmed 2026-12-28 from both printed sources independently (section 0.3) — no longer an inference.**
2. Move the asenapine-patch entries from `med_id` 732 to 729 in both tables.
3. Decide how LAIs should be converted at all; at minimum stop reusing the oral per-mg factor, and
   record the injection interval rather than relying on `med_frequency_per_month`.
4. Fix the four LAI data-entry errors at source, or add a validation rule.
5. **Done 2026-12-24** — dropped the orphan `public.data_dictionary`, backed up first. Section 7.
6. Discard the `0.45` bromazepam candidate — it matches no source under any anchor.

**P1 — values to correct or document**

7. lumateperone 525 → **175** (7.0 per CPZ 100, ICSAD-2, its only published value, rated Low
   confidence by its own authors). ~~262.5 (10.5), both sources agree~~ — wrong: the Maudsley 13th
   edition has no lumateperone, so there is no second source. 2 subjects.
8. lurasidone 1500 → 500, 750 or 1000 (20 ICSAD-2 and DDD, 30, or 40 Maudsley), depending on which
   source is chosen. **28 subjects — the most-used drug on this list.**
9. Decide cariprazine: ours is 0.75 and matches neither source — Maudsley 13th ed halved gives 1.5,
   ICSAD-2 on the divide-by-6 convention gives 1.0 (section 0.6). A source choice, not a bug.
   11 subjects. (Item 16d below was the same decision, now merged here.)
10. fluphenazine oral 1 → 1.0101; prochlorperazine IM 0.23 → 0.227273; aripiprazole IM 0.53 → 0.533333.
11. Give amisulpride 75 a source or replace it (116.3 / 133 / 200 are the published options).
12. Document clozapine 100 as the DDD value, and quetiapine 75 / ziprasidone 60 as Woods values.
13. eszopiclone 1.5 → 2.5 (Inada & Inagaki 2015). The only benzodiazepine value hard to defend.
14. Enable bromazepam 2.75, nitrazepam 5, loprazolam 0.75, lormetazepam 0.75 — all Ashton-consistent.
15. Add flunitrazepam 0.5 and clotiazepam 10; both appear in the cohort today.
16. Fix lemborexant's class in REDCap (it is not a benzodiazepine) and add an explicit exclusion list.

**P1b — added 2026-12-28, from the papers**

16b. Decide the ICSAD rescaling convention and state it (section 0.5). Divide-by-6, the sources' own
     chlorpromazine ratio, is applied now; it is reversible but should be a reviewer's choice.
16c. Give perphenazine 8 and thiothixene 4 a source or replace them — they match nothing published
     (section 0.1). Published options: perphenazine 8.9 (Davis 1974), 10 (Maudsley, DDD), 5 (Gardner);
     thiothixene 5.2 (Davis 1974), 5.0 (Gardner), 10 (DDD). Low urgency in this cohort: thiothixene
     has 1 subject, and perphenazine appears only inside the amitriptyline-perphenazine combination
     (4 subjects), whose recorded dose is ambiguous anyway.
16d. **Merged into item 9** — cariprazine is one decision, not two.
16e. Decide whether the pipeline should divide an injection by its interval, as Leucht does, rather
     than by 30.4375 (section 0.2) — and consider ICSAD-2 Table 3 as the LAI scheme (section 0.8).

**P2 — structure**

17. **Done 2026-12-24** — every entry in `lib/equivalents/*.json` carries `source`, `status`, a note
    and the published `alternatives`, with citations in `sources.json`. Sensitivity analyses can
    subset on those fields.
18. **Done 2026-12-24** — `/equivalents` names each table ("Leucht conversion calculator (five
    methods)", "Chlorpromazine-based (composite)") and shows every citation with its own authors'
    caveat.
19. Add a coverage test: every `med_id` of class ANTIPSYCHOTIC in the dictionary has a factor in both
    tables, or is listed in an explicit "deliberately absent" set with a reason. Half of this exists —
    the data files carry `excluded` lists — but nothing enforces them, so a new `med_id` can still
    arrive unfactored and unnoticed. **Not done.**
22. **Done 2026-12-28** — every entry carries a `verified` block (source, locus, date, what the source
    prints), rendered in the expanded row, and `lib/__tests__/equivalents-verified.test.ts` fails the
    build if anything claims `status: "verified"` without one. That test is what would have caught the
    Davis attribution.
20. Add a Z-drug-only exposure term alongside the pooled benzodiazepine total, and report the
    cohort total under Ashton and under VA/DoD. 18 subjects are benzodiazepine-exposed via Z-drugs
    alone, and Ashton runs ~2× VA/DoD for the four most-prescribed drugs.
21. `antidepressant_fluoxetine_40mg_...`: **Done 2026-12-24** — the web UI computes
    fluoxetine-equivalent exposure from it, live, with no pipeline column and so no effect on
    `test:parity`. Antidepressants are the most-prescribed class in the cohort (sertraline 631
    subjects, fluoxetine 576, escitalopram 469); duloxetine (84), desvenlafaxine (66), vortioxetine
    (29), vilazodone (7) and esketamine (2) read NA, because Hayasaka covers none of them and the
    DDD-derived candidates are held. `drug_equivalent_dose` is **still dead**: its sulpiride value
    now has a `med_id` to attach to (767, section 7), its pericyazine value has none.
