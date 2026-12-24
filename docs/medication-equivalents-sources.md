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
| fluphenazine 2, perphenazine 8, pimozide 2, trifluoperazine 5, thiothixene 4, thioridazine 100 | Davis-derived US textbook potency table (close to, not identical with, Davis 1974) |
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

| Drug | Ours | Maudsley T1.5 ÷2 | ICSAD-2 ÷4 | Verdict |
| --- | --- | --- | --- | --- |
| aripiprazole | 7.5 | 7.5 | 7.5 | correct |
| asenapine | 5 | 5 | 5 | correct |
| brexpiprazole | 1 | 1 | 1 | correct |
| cariprazine | 0.75 | **0.75** | 1.5 | matches Maudsley; sources disagree |
| iloperidone | 4 | 6 | 5 | matches neither (ICSAD-2 confidence "Low") |
| **lurasidone** | **60** | 40 | 30 | **too weak**; 60 is the un-halved olanzapine-10 value |
| **lumateperone** | **21** | 10.5 | 10.5 | **2× too weak**; both sources agree on 10.5 |

Lumateperone is the clean defect: the two independent sources agree, and the ED95 estimate
(Furukawa et al. eClinicalMedicine 2026;94:103847) gives ~11 on this scale. Cross-check within our own
code: the standard factor is 50/525 = 0.095 against Leucht's 0.182, a ratio of 1.9, while olanzapine's
two factors agree within 4%.

Cariprazine is **not** a bug — 0.75 is exactly Maudsley's value. It is a source disagreement to decide,
not an error to fix.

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

- fluphenazine oral `1` → spreadsheet has 1.0101 (Davis & Chen 2004 ED95 6.25 mg/d). Treating
  fluphenazine as a second exact anchor is wrong, though the error is 1%.
- prochlorperazine IM `0.23` → Gardner's IM value is 0.227273; 0.23 is its oral olanzapine-unit figure.
- aripiprazole IM `0.53` → 0.533333.
- paliperidone palmitate 3-monthly `0.56532` is **not published**; it is PP1M × 6/7, an in-house
  derivation with a sound rationale (PP3M is dosed at 3.5× the PP1M dose per 3 months) that should
  be commented as such.

## 3. Long-acting injectables: the largest structural problem

Both tables give LAIs the same per-mg factor as the oral drug. No published scheme does this — each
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

Three fingerprints pin it to the 2007 revision rather than the 2002 book: eszopiclone (approved Dec
2004) appears only in the revision; the midpoint rule is applied to exactly the three ranged drugs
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
DOI 10.1016/j.jad.2015.03.021 — Table 1, primary-analysis column. 23 of 24 values match digit for digit.

- **`citalopram: 36` is unsourced.** Hayasaka lists citalopram as `n.a.` (no eligible studies). The
  only arithmetic reaching 36 is 2 × escitalopram 18. Furukawa et al. Lancet Psychiatry 2019;6:601–9
  Table 1 gives a citable **40**. Still open, and since the table is in use, 36 now counts for the 72
  subjects on citalopram.
- `maprotiline` was misspelled `matprotiline`, so its key could never match. Fixed 2026-12-24; the value
  118 is unchanged and nobody in the cohort takes it.
- Weak rows: escitalopram 18, lofepramine 250.2, mianserin 101.1 and
  nortriptyline 100.9 each rest on a single trial; doxepin 140.1 failed the authors' own sensitivity
  analysis (93.2–196.3 across analyses).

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
2. Move the asenapine-patch entries from `med_id` 732 to 729 in both tables.
3. Decide how LAIs should be converted at all; at minimum stop reusing the oral per-mg factor, and
   record the injection interval rather than relying on `med_frequency_per_month`.
4. Fix the four LAI data-entry errors at source, or add a validation rule.
5. **Done 2026-12-24** — dropped the orphan `public.data_dictionary`, backed up first. Section 7.
6. Discard the `0.45` bromazepam candidate — it matches no source under any anchor.

**P1 — values to correct or document**

7. lumateperone 525 → 262.5 (i.e. 10.5 per CPZ 100). Both sources agree.
8. lurasidone 1500 → 750 or 1000 (30 or 40), depending on which source is chosen.
9. Decide cariprazine (Maudsley 0.75 vs ICSAD-2 1.5) — a source choice, not a bug.
10. fluphenazine oral 1 → 1.0101; prochlorperazine IM 0.23 → 0.227273; aripiprazole IM 0.53 → 0.533333.
11. Give amisulpride 75 a source or replace it (116.3 / 133 / 200 are the published options).
12. Document clozapine 100 as the DDD value, and quetiapine 75 / ziprasidone 60 as Woods values.
13. eszopiclone 1.5 → 2.5 (Inada & Inagaki 2015). The only benzodiazepine value hard to defend.
14. Enable bromazepam 2.75, nitrazepam 5, loprazolam 0.75, lormetazepam 0.75 — all Ashton-consistent.
15. Add flunitrazepam 0.5 and clotiazepam 10; both appear in the cohort today.
16. Fix lemborexant's class in REDCap (it is not a benzodiazepine) and add an explicit exclusion list.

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
