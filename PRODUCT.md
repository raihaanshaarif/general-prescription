# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary:** a Bangladeshi general practitioner in a busy private chamber, writing a prescription in a few minutes while the patient sits in front of them.
- **Secondary:** front-desk staff who book visits, register patients and take payment.
- **Also:** the clinic admin (team, chambers, settings, reports) and the superadmin who sells licences and packages to clinics.

## Product Purpose
A clinic and prescription management app for general practice across one or more chambers. It covers patients, appointments, prescriptions, billing, inventory, finance and reports. It began as a copy of the owner's dental app with the dental parts removed (teeth, dental chart, dental history, treatment plan, dental lab). The prescription section is the part being customised for general practice. Success means a doctor finishes a correct, printable prescription quickly, and the clinic runs its day without other software.

## Positioning
Four things together, which other Bangladeshi prescription software rarely offers at once:
1. **Fast prescription writing:** few clicks, templates, favourites and a fast medicine search.
2. **The clinic business in one place:** billing, dues, inventory, team and reports beside the prescriptions.
3. **Printouts ready for Bangla:** each doctor picks English or Bangla for doses, meal times, durations and advice, and sets their own print layout. Medicine names stay in English.
4. **Multi-clinic SaaS:** a superadmin back office sells licences and packages to separate clinics.

## Operating Context
- Mostly used on a desktop or laptop in the chamber. Phones must work for checking things.
- Printed prescriptions are the main thing the patient takes away. Print layout is set per doctor in Settings → Print Layout.
- Bills: a CON- consultation bill for each booking, from the doctor's fees (new / follow-up / report); INV- bills for investigations marked "Done here".
- The medicine list comes from a brands CSV that the superadmin imports in Superadmin → Medicine Database.

## Capabilities and Constraints
- Next.js, Prisma and PostgreSQL. Roles: superadmin, admin, doctor, staff.
- Keep the dental app's design and structure. Don't invent a new structure; only the prescription section is customised.
- The interface is in English only. Bangla applies to the printed dose, meal-time, duration and advice text.
- Planned, not yet built (from the gap review): uploading drug interaction files, a BMDC field, favourites, report upload, SMS reminders.

## Evidence on Hand
- Demo data comes from `prisma/seed.ts`; demo logins are in README.md.
- There are no real testimonials, customer counts, prices or benchmarks. Don't invent any.

## Product Principles
1. The doctor's minutes with the patient come first. Every extra click in the prescription flow costs something.
2. The printout is the product the patient sees. It must be correct and clear in both languages.
3. One app runs the whole clinic day, so screens should feel like one system, not separate tools.
4. Keep each clinic's data separate from every other clinic's.
