/**
 * Dose equivalence tables, copied from ampscz-formsdb/formsdb/constants.py
 * (med_idx_drug_equivalent_dose, med_idx_drug_equivalent_dose_leucht,
 * benzodiazepine_diazepam_5mg_drug_equivalent_dose).
 *
 * Keep them identical: `pnpm test:parity` compares the results with
 * forms_derived.medication_derived.
 */

/** Antipsychotics by med_id: dose equivalent to 50 (haloperidol = 50). mg haloperidol = mg × 50 / value. */
export const AP_EQUIVALENT_DOSE: Readonly<Record<number, number>> = {
  238: 1875, // amisulpride/Solian
  305: 187.5, // aripiprazole/Abilify
  725: 187.5, // aripiprazole/Abilify ACUTE INJECTION
  547: 187.5, // aripiprazole LAI/Abilify Maintena
  723: 187.5, // aripiprazole lauroxil LAI/Aristada
  530: 125, // asenapine/Saphris
  732: 125, // asenapine patch/Secuado
  574: 25, // brexpiprazole/Rexulti
  721: 18.75, // cariprazine/Vraylar
  256: 2500, // chlorpromazine/Thorazine
  257: 2500, // chlorpromazine/Thorazine ACUTE INJECTION
  69: 2500, // clozapine/Clozaril
  403: 100, // droperidol/Inapsine
  727: 100, // droperidol/Inapsine ACUTE INJECTION
  220: 50, // fluphenazine/Prolixin/Permitil
  222: 50, // fluphenazine LAI/Prolixin Decanoate
  122: 50, // haloperidol/Haldol
  123: 50, // haloperidol/Haldol ACUTE INJECTION
  124: 50, // haloperidol LAI/Haldol Decanoate
  532: 100, // iloperidone/Fanapt
  728: 525, // lumateperone/Caplyta
  540: 1500, // lurasidone/Latuda
  201: 125, // olanzapine/Zyprexa/Symbyax/Lybalvi
  726: 125, // olanzapine/Zyprexa ACUTE INJECTION
  720: 125, // olanzapine LAI/Relprevv
  531: 50, // paliperidone/Invega
  546: 50, // paliperidone palmitate LAI/Invega Sustenna
  722: 50, // paliperidone palmitate LAI/Invega Trinza
  408: 50, // pimozide/Orap
  110: 200, // amitriptyline perphenazine/Etrafon/Etrafon Forte/Triavil
  270: 200, // perphenazine/Trilafon
  271: 200, // perphenazine/Trilafon ACUTE INJECTION
  235: 1875, // quetiapine/Seroquel
  300: 50, // risperidone/Risperdal
  425: 50, // risperidone LAI/Risperdal Consta
  452: 50, // risperidone SC LAI/Perseris
  184: 100, // thiothixene/Navane
  158: 2500, // thioridazine/Mellaril
  244: 125, // trifluoperazine/Stelazine
  245: 125, // trifluoperazine/Stelazine ACUTE INJECTION
  304: 1500, // ziprasidone/Geodon
  724: 1500, // ziprasidone/Geodon ACUTE INJECTION
  538: 1500, // ziprasidone/Geodon or placebo (Blinded)
};

/** Antipsychotics by med_id, Leucht table. mg haloperidol = mg × value. */
export const AP_LEUCHT_FACTOR: Readonly<Record<number, number>> = {
  238: 0.01089, // amisulpride/Solian
  305: 0.55043, // aripiprazole/Abilify
  725: 0.53, // aripiprazole/Abilify ACUTE INJECTION
  547: 0.38311, // aripiprazole LAI/Abilify Maintena
  723: 0.43923, // aripiprazole lauroxil LAI/Aristada
  530: 0.42285, // asenapine/Saphris
  732: 0.67191, // asenapine patch/Secuado
  574: 1.88204, // brexpiprazole/Rexulti
  721: 0.82962, // cariprazine/Vraylar
  256: 0.01073, // chlorpromazine/Thorazine
  257: 0.05, // chlorpromazine/Thorazine ACUTE INJECTION
  69: 0.01043, // clozapine/Clozaril
  403: 0.83454, // droperidol/Inapsine
  727: 3.2, // droperidol/Inapsine ACUTE INJECTION
  220: 1, // fluphenazine/Prolixin/Permitil
  222: 4.63634, // fluphenazine LAI/Prolixin Decanoate
  122: 1, // haloperidol/Haldol
  123: 1, // haloperidol/Haldol ACUTE INJECTION
  124: 1.54545, // haloperidol LAI/Haldol Decanoate
  532: 0.31446, // iloperidone/Fanapt
  728: 0.18238, // lumateperone/Caplyta
  540: 0.04305, // lurasidone/Latuda
  201: 0.41727, // olanzapine/Zyprexa/Symbyax/Lybalvi
  726: 0.5, // olanzapine/Zyprexa ACUTE INJECTION
  720: 0.31972, // olanzapine LAI/Relprevv
  531: 0.47416, // paliperidone/Invega
  546: 0.65954, // paliperidone palmitate LAI/Invega Sustenna
  722: 0.56532, // paliperidone palmitate LAI/Invega Trinza
  408: 1.04318, // pimozide/Orap
  270: 0.28005, // perphenazine/Trilafon
  271: 0.5, // perphenazine/Trilafon ACUTE INJECTION
  235: 0.01313, // quetiapine/Seroquel
  300: 1.01118, // risperidone/Risperdal
  425: 2.42396, // risperidone LAI/Risperdal Consta
  452: 1.987, // risperidone SC LAI/Perseris
  184: 0.27957, // thiothixene/Navane
  158: 0.01669, // thioridazine/Mellaril
  244: 0.41727, // trifluoperazine/Stelazine
  245: 1, // trifluoperazine/Stelazine ACUTE INJECTION
  304: 0.03396, // ziprasidone/Geodon
  724: 0.25, // ziprasidone/Geodon ACUTE INJECTION
  538: 0.03396, // ziprasidone/Geodon or placebo (Blinded)
  75: 0.09597, // prochlorperazine/Compazine
  76: 0.23, // prochlorperazine/Compazine ACUTE INJECTION
  242: 0.02667, // promazine/Sparine
};

/** Benzodiazepines and Z-drugs by name: dose equivalent to 5 mg diazepam. mg diazepam = mg × 5 / value. */
export const BZD_EQUIVALENT_DOSE: Readonly<Record<string, number>> = {
  diazepam: 5,
  alprazolam: 0.25,
  chlordiazepoxide: 12.5,
  clobazam: 10,
  clonazepam: 0.25,
  clorazepate: 7.5,
  estazolam: 0.75,
  eszopiclone: 1.5,
  flurazepam: 11.25,
  halazepam: 10,
  lorazepam: 0.5,
  oxazepam: 10,
  prazepam: 7.5,
  quazepam: 10,
  temazepam: 10,
  triazolam: 0.25,
  zaleplon: 10,
  zolpidem: 10,
  zopiclone: 7.5,
};
