# Drug interaction lists

Three files, imported by the super admin at **Drug Interactions** in the super admin menu. The
first two go together; the third is optional and, when left out, the condition rules already
loaded are kept. Until they are imported, prescriptions get no reviewed alerts.

| File | What it holds |
|---|---|
| `drug-classes.csv` | Which group each ingredient belongs to. `ingredient` is the name exactly as the medicine database (DIMS file) writes it. |
| `interaction-rules.csv` | One row per interaction between two groups: severity (`serious` or `caution`), the effect, and what to do. |
| `condition-rules.csv` | One row per medicine group that needs care in a patient with a condition: asthma, kidney disease, pregnancy, a child under 12. `keywords` are the words that recognise the condition, separated by `|`. |

## Status: draft, awaiting clinical review

These lists were drafted for dental prescribing and have **not** been reviewed by a pharmacist or
doctor. Review them before importing on the live server.

For the reviewer, in `interaction-rules.csv`:

- `dims_text_agrees` quotes a sentence from the medicine database's own interaction text that
  names the other side of the rule. It shows the rule is not invented, not that its wording or
  severity is right. Three rules have no such sentence; check those first.
- `note_for_reviewer` flags rules that need a decision.
- Fill in `reviewed_by`, `reviewed_on` and `decision`. A rule whose `decision` is `remove` or
  `reject` is left out at import. Change `severity`, `effect` or `action` directly in the file.
- To add a rule, add a row. Both groups must exist in `drug-classes.csv`. A rule with the same
  group on both sides means "two medicines of this kind together".

## What the checker does with them

- Every medicine on a prescription is checked against every other, and against the medicines
  the patient is recorded as already taking. Two medicines the patient already takes are never
  checked against each other.
- Creams, ointments, gels, eye, ear and nose products, mouthwashes and inhalers are left out,
  because too little is absorbed. Miconazole oral gel is the exception.
- The two ingredients of one combination product are not checked against each other.
- Recorded allergies are checked against every medicine, local products included. An allergy to
  one member of a class stops the whole class; penicillin allergy gives a caution on cephalosporins.
- Where no rule covers a pair but the medicine database's interaction text for one names the
  other, a grey note is shown with the sentence. These are not reviewed.

## Conditions

A condition is recognised three ways: from the **medical history** tags on the prescription, by
the keywords (so "CKD stage 3" and "Kidney disease" both match `kidney|renal|ckd`); from
**Pregnant** or **Breastfeeding** recorded on the patient; and from **age** ("Child under 12",
"Child under 16", "Under 18", "Age 65 or over"). A history written as a denial ("No asthma")
still matches: keep medical history to what the patient has.

## Checks that are not in these files

These are worked out in the app (`src/lib/rx-safety.ts`) and should be reviewed there:

- **Paracetamol daily total** across every product on the prescription: 4 g for an adult, 60 mg/kg
  for an adult under 50 kg, 75 mg/kg for a child under 12 (only when the weight is entered).
  Liquid doses are counted as 5 ml spoonfuls; drops and injections are not counted.
- **Local anaesthetic maximum dose**, from the table `ANAESTHETICS`: lidocaine with adrenaline
  7 mg/kg to 500 mg, plain lidocaine 4.4 mg/kg to 300 mg, articaine 7 mg/kg to 500 mg,
  mepivacaine 6.6 mg/kg to 400 mg, prilocaine with felypressin 6 mg/kg to 400 mg, bupivacaine
  2 mg/kg to 90 mg. The product leaflet is the authority.
- **Courses still running** from earlier visits count as medicines the patient already takes.
  A course with no readable length is taken as 7 days; "Continue" as 90 days.

## Left out on purpose

- Antibiotics with hormonal contraceptives: current guidance does not support reduced efficacy
  with non-enzyme-inducing antibiotics, so no alert. The medicine-database note still appears.
- Dose checks other than paracetamol and local anaesthetic.
- Interactions outside dental prescribing and common long-term medicines. The lists hold about
  150 rules; full commercial databases hold hundreds of thousands of pairs.
