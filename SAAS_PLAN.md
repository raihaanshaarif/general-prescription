# SaaS plan: one app, many clinics

Goal: the super admin creates a license for a clinic and its owner. The owner creates chambers
and users up to the limits the super admin sets. Suspending a license blocks everything under it:
users, chambers, patients, shared links. Reactivating restores everything untouched.

## Decisions

| Question | Decision |
|---|---|
| One license = | One clinic business (owner + its chambers, users and patients) |
| Payments | Manual: super admin sets expiry dates |
| Signup | Only the super admin creates clinics |
| Time zone | All clinics are in Bangladesh: one app-wide zone (Asia/Dhaka); per-clinic setting removed |
| Patient numbers | Each clinic numbers its patients from 1 |
| Super admin access to clinic data | None. An audited "open as support" button may come later |
| Medicines, dosages, meals, durations, diagnoses, treatment plans | Shared; only the super admin edits |
| Chief complaints, systemic alerts, dental history, plan-record sets | Shared; only the super admin edits |
| Investigations | Names shared; price and "done in chamber" per clinic |
| Medicines | Shared list plus private medicines a clinic adds for itself |
| Advice (suggestions) | Shared default set plus private advice each doctor adds |
| Prescription templates, print layouts | Already per doctor; unchanged |

## Data design

| Group | Tables | Rule |
|---|---|---|
| Shared | MedicineDosage, MedicineMeal, MedicineDuration, Diagnosis, TreatmentPlan, ChiefComplaint, SystemicAlert, DentalHistory, Investigation (name, tooth mode), TreatmentPlanRecordsSet | No license column. Super admin edits |
| Shared + private | Medicine (`licenseId` optional), Suggestion (`doctorId` optional) | Empty = shared |
| Per clinic | User (except super admin), Chamber, DoctorChamber, StaffChamber, Patient, Appointment, AppointmentLog, Prescription, PrescriptionShare, PrescriptionTemplate, PatientLedger, Bill, PaymentTransaction, BillAdjustment, WriteOff, LedgerAudit, InventoryCategory, InventoryStore, InventorySupplier, InventoryItem, StockIssued, Expense, LabCase, AuditLog, RecordVersion, Settings | `licenseId` required |
| New | License, InvestigationPrice (licenseId, investigationId, inChamber, price) | |
| App-wide | RateLimit | Unchanged |

Every clinic table carries its own `licenseId`, even where it could be worked out through a
parent row, so one filter works everywhere and a missed join fails closed.

## Stages

### Stage 0: fix today's holes (done)
- License checked at login and on every request (session callback), not only on dashboard pages.
  APIs, the queue screen and shared prescription links are blocked while it is suspended or expired.
- Login page sends signed-in users on itself, so an ended session cannot loop between pages.
- `maxChambers` and `maxUsers` enforced (new chamber, new user, turning a login back on).
- `scripts/create-superadmin.js` takes the password from `SUPERADMIN_PASSWORD`.

### Stage 1: schema and migration (done)
Migration `20261203000000_multi_clinic_licenses`, all-or-nothing in one transaction:
1. `licenses` replaces `app_license`. License 1 is the existing clinic: it keeps the old license's
   active flag, plan, dates and limits, and takes the clinic name from Settings.
2. `license_id` on all 26 clinic tables, every existing row set to license 1, with a foreign key
   (a license with data cannot be deleted). The super admin's `license_id` is empty.
3. Bill, receipt, adjustment and write-off numbers are unique per license.
4. Settings: one row per license. The migration stops, changing nothing, if there is more than one.
5. `patients.patient_no`: existing patients keep their id as their number; new ones get the
   clinic's next number (`src/lib/patient-number.ts`, locked so two registrations can't clash).
6. Login no longer checks `User.subscriptionExpiration`; the license governs access.
7. Time zone setting removed; the server runs in Asia/Dhaka (`CLINIC_TIME_ZONE` overrides).

Deliberately left for stage 2:
- `license_id` columns default to 1 so every existing insert keeps working. Stage 2 passes the
  session's license on every insert, then drops the defaults so a missed insert fails to compile.
- The app still serves license 1 (`DEFAULT_LICENSE_ID` in `src/lib/license-check.ts`).
- Screens still show `PIDN-{patient.id}` (about 25 places). For license 1 the number is the same;
  each screen switches to `patientNo` when its module is converted. Patient search by PIDN too.
- Bill numbers are still generated from one app-wide sequence per prefix.

### Stage 2: isolation (done)
How a clinic is kept to its own data, in three layers:
1. **Session.** Sign-in puts the user's `licenseId` in the session and every request re-checks the
   user and their clinic's license (`src/lib/auth.ts`). The super admin has no clinic and is kept
   to `/superadmin`.
2. **Database client** (`src/lib/db.ts`, `src/lib/tenant-scope.ts`). `prisma` adds
   `licenseId = <signed-in clinic>` to every read, update and delete on the 26 clinic tables,
   stamps it on every create, strips it from updates, and refuses nested writes into clinic
   tables. With no clinic known it refuses outright (`NoClinicError`). `rawPrisma` is the
   unguarded client, used only for sign-in, the super admin, usernames, your own account and
   opening a shared prescription link. `withLicense(id, fn)` runs work as one clinic outside a
   request (scripts, tests, public links).
3. **Database** (migration `20261203100000_clinic_isolation`). A row written without a
   `license_id` is refused (`missing_license_id()` default). A trigger on every clinic table refuses
   a row that points at another clinic's row (a bill at another clinic's patient, a doctor at
   another clinic's chamber ...), inside the same transaction. Rows written before keep working.

Also in this stage:
- Patients are shown, printed, searched (`PIDN-12`) and named in PDF files by their per-clinic number.
- Settings, the default chamber, bill numbering, plan limits and the license check are per clinic.
- The "subscription not active" page names the clinic through a signed, 30-minute token.
- `scripts/create-clinic-admin.js` creates an admin for a clinic from the server terminal.
- Tests: `src/__tests__/clinic-isolation.db.test.ts` (two clinics try to read, change and link to
  each other's data) alongside the existing database suite. Run both against a throwaway database:
  `TEST_DATABASE_URL=postgresql://.../dental_test DATABASE_URL=$TEST_DATABASE_URL npm test`.

Not covered: raw SQL (`$queryRaw`) is not limited, so don't use it on clinic tables. Appointment
numbers (APPN-12) are still the app-wide id.

### Stage 3: shared lists (done)
Migration `20261203200000_shared_lists`. Who keeps which list is set in `src/lib/shared-lists.ts`;
the list API (`/api/settings/[entity]`) enforces it and the screens hide what a user can't change.
| List | Rule |
|---|---|
| Chief complaints, medical and dental history, investigation names and tooth mode, diagnoses, treatment plans, plan-record sets, dosages, meals, durations | Shared; only the super admin changes them (`/superadmin/lists`) |
| Medicines | Shared list plus a clinic's private medicines (`medicines.license_id`), seen by that clinic only |
| Advice | Shared defaults, plus the clinic's own (added by an admin), plus each doctor's own (`suggestions.doctor_id`), seen by that doctor and their staff |
| Investigation price and "done in the chamber" | Per clinic (`investigation_prices`); clinic 1 kept the prices it had set |
| Inventory categories, stores, suppliers | Each clinic's own (unchanged) |

The database client shows a clinic the shared rows plus its own, lets it change only its own, and
refuses reading clinic rows through a shared table (e.g. an investigation's prices), since only a
query's own table is limited to the clinic. Test: `src/__tests__/shared-lists.db.test.ts`.

### Stage 4: super admin panel (done)
`/superadmin` lists every clinic with its plan, state (active, suspended, expired, days left)
and usage (chambers and active users against the limits, patients). From there:
1. **New clinic:** name, plan, start and expiry dates, limits, and the owner's admin login with a
   temporary password. License, settings row and admin are created together or not at all; the
   owner must set their own password at first sign-in.
2. **Manage a clinic:** rename, change plan, dates and limits, suspend with a message, reactivate.
   Changes apply on the clinic's next request. Expiry dates are whole days: a clinic works until the
   end of its last day.
3. **Add admin:** another admin login for a clinic, e.g. when its only admin has left.
API: `GET/POST /api/superadmin/licenses`, `GET/PATCH /api/superadmin/licenses/[id]`,
`POST /api/superadmin/licenses/[id]/admins` (super admin only). Test:
`src/__tests__/superadmin-clinics.db.test.ts`.

### Stage 5: suspension and limits per license (done in stage 2)
1. Suspended or expired license: its users are blocked on pages, APIs, login, queue screen and
   shared links. Data is untouched.
2. Lowering a limit below current use blocks new chambers or users; nothing is deleted.

### Stage 6: operations and rollout
1. Nightly database backup covers all clinics. (Set up in Coolify on the Postgres resource.)
2. Per-clinic export (done): a clinic admin downloads Settings → Export Data, the super admin
   uses "Download data" on a clinic. One JSON file with every clinic table, paged 500 rows at a
   time; passwords, login state and share-link tokens are left out; each download is audited.
   A table added to the clinic models without an export entry stops the app at startup.
3. Appointment numbers per clinic (done), like patient numbers: existing appointments keep
   their old number, new ones continue per clinic under an advisory lock.
4. Run the migration on a copy of the live database, test as two clinics, then deploy.

## Audit notes (2 Dec 2026)
- ~330 database calls in 85 files; 117 look a record up by id alone.
- Singletons that assume one clinic: `Settings` id 1, `isDefault` chamber, global bill-number sequences,
  `process.env.TZ` set from settings, global patient ids.
- Routes that take ids without an ownership check today: `chambers/[id]/doctors`, `settings/[entity]`
  PATCH/DELETE, `admin/enforce-business-rules` (this last one was never called and was removed on 10 Dec 2026).

## Super admin back office (3 Dec 2026)

Done:
- Stage 1, packages and subscriptions: price, duration, chamber/user/patient limits, features
  (lab, inventory, finance, reports, export). Applying a package records a subscription with the
  terms as sold. Features outside the package are hidden and refused. After the end date:
  reminder, 7 grace days (platform setting), then locked until renewed (nothing deleted).
  Existing clinics move onto a package with one click ("Put existing clinics on it").
- Stage 4, support access: "Open clinic" as the clinic's hidden Support login, view only or with
  changes (with a reason), 30 minutes. Not shown to the clinic, not in its audit log; pages and
  changes go to the platform audit log (Support log). Changes made name "Support" as author.

- Stage 2, billing: invoices (issued when a package with a price is applied, or by hand),
  payments applied oldest due first with extra kept as credit, voids and reversals, printable
  invoices and receipts, Billing page (totals, lateness, balances per clinic), Settings page
  (company details, how to pay, due days, grace days). No VAT.

- Stage 3: Dashboard (clinics working, trials, ending soon, grace/locked/suspended, MRR,
  collected, owed, overdue; lists to act on: ending in 30 days, in grace, locked, overdue, near
  limits, no sign-in for 14 days; database size). Clinic panel: logins with reset password /
  sign out / turn off, platform notes, last sign-in.
- Stage 5: Reports (MRR/ARR by package, month by month invoiced/collected/new/lost, renewals in
  30/60/90 days with their value, trial conversion, top paying clinics, CSV).
- Stage 6: Staff with roles (owner, manager, finance, support; only an owner adds staff, always
  one owner left), two-factor sign-in with an authenticator app (owner can reset it), and
  announcements to all or chosen clinics for a period.

Not built: email/SMS reminders (need a provider account), online payment gateway.

## Medicine database (3 Dec 2026)

Done: one shared table with the DIMS brands file's 21 columns as given. Super admin → Medicine
Database imports the CSV (sent gzipped in pieces, loaded in the background); each import replaces
the whole list, and a failed one changes nothing. Read-only to every clinic. The prescription
editor's medicine box searches it and has "Same generic".

Later (the research section): brand page, generic page with all its brands, manufacturer pages,
filters by form and maker. It reads the same table through /api/medicine-db.
Check the right to share the DIMS data before offering it to other clinics.
