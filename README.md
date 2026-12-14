# Prescription Management System

A clinic and prescription management app for general practice, built with Next.js and designed for multi-chamber clinics. It started as a copy of the dental management app, with the teeth, treatment plan and dental lab parts taken out. Manage patients, appointments, prescriptions, billing, inventory, and more — all from one place.

---

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL database
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd general-prescription

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your database credentials

# Push database schema
npx prisma db push

# Seed demo data
npx tsx prisma/seed.ts

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Demo Credentials

| Role | Username | Password |
|------|----------|----------|
| Admin | demo | demo |
| Doctor | doctor | demo |
| Doctor 2 | doctor2 | demo |
| Staff | staff | demo |

---

## Environment Variables

Create a `.env` file in the root directory:

```env
DATABASE_URL="postgresql://postgres:your_password@localhost:5432/general_prescription"
NEXTAUTH_SECRET="generate-a-random-32-char-string"
NEXTAUTH_URL="http://localhost:3000"
```

---

## User Guide

### 1. Login & Chamber Selection

After logging in, you'll be asked to select which **chamber** (clinic location) you're working at today. All data (appointments, bills, inventory) will be scoped to that chamber.

- If you have only one chamber, it auto-selects
- Click the chamber pill in the top navbar to switch chambers anytime

### 2. Dashboard

The dashboard shows:
- **Revenue overview** — Total bills, cash/card/mobile income, outstanding dues
- **Quick stats** — Total patients, today's visits, pending, upcoming
- **Pending appointments** — Table of appointments awaiting confirmation
- **Upcoming appointments** — Next 30 days sidebar

### 3. Patients

**Add Patient** (`Alt+N`, `⌥N` on a Mac)
- Enter name (required), phone, email, gender, age or date of birth, blood group, address, occupation
- Age can be entered as a number (e.g., 30) or as a date of birth — both work

**Patient List**
- Search by name, patient ID, or phone number
- Export to CSV with the Export button
- Click any patient to view their profile

**Patient Profile**
- View all patient details, financial summary, and appointment history
- Edit patient info with the "Edit Patient" button
- Create new appointment directly from the profile

### 4. Appointments

**Add Appointment** (`Alt+A`, `⌥A` on a Mac)
- Select patient, doctor, date/time
- Chamber is automatically set to your active chamber

**Today's Appointments**
- Shows only today's appointments at your current chamber

**All Appointments**
- Filter by status (Pending/Confirmed/Completed/Cancelled)
- Filter by date range (From/To)
- Search by patient name, doctor, phone, or ID

**Calendar View**
- Monthly calendar showing appointments as colored dots
- Click any appointment to open it

**Appointment Detail (Prescription)**

#### Prescription
1. Use the editing panel to add:
   - Chief complaints, medical history, on examination, investigations, diagnosis
   - **Medicines** — search by name, set dose, duration, meal timing, instructions
   - **Suggestions** — advice grouped by type
   - **Next visit date**
2. The prescription preview shows exactly how it will print
3. Click **Print** to print the prescription

**Medicine History**: Every time medicines change, a dated snapshot is saved. Click "Medicine History" to view past prescriptions and "Load ↑" to re-use a previous set.

**Auto-save**: All changes are automatically saved 2 seconds after you stop editing.

### 5. Billing

**Consultation Bills / Investigation Bills**
- A consultation bill is made at booking from the doctor's fee for the visit type (new, follow-up, report)
- Create bills linked to patients
- Track total, discount, paid, and due amounts

**Due Collection**
- Search for a patient by name, ID, or phone
- See all outstanding bills sorted oldest first
- Enter collection amount — payment auto-distributes across bills (FIFO)
- Supports partial payments
- Records payment method (Cash/Card/Mobile Banking)

### 6. Inventory

**Add Stock**
- Add items to your current chamber's inventory
- Set category, supplier, quantity, unit, price

**Stock List**
- View all items at current chamber
- Low stock alerts (≤5 items)
- Total stock value calculation

**Stock Issued**
- Record items consumed from stock
- Select item, quantity, reason, issued to
- Automatically deducts from stock
- Full issue history with dates

### 7. Settings

**Chambers** (Admin only)
- Create/edit clinic locations
- Assign doctors to chambers
- Configure print layout per chamber (left header, right header, footer)
- Option for pre-printed pads (blank space instead of digital header)

**Print Layout Customizer**
- Rich text editor for header left/right and footer
- Bold, italic, underline, text size, alignment
- Live preview of how prescription will look

**Dynamic Data Settings**
- Chief Complaints, Medical History, On Examination
- Investigations, Diagnosis
- Medicines, Medicine Dosages, Suggestions
- Inventory Categories, Suppliers
- Prescription Templates

**Doctors Management** (Admin only)
- View all doctors
- Edit details, change password, activate/deactivate

### 8. HRM (Staff Management)

- Add staff members (doctors, staff, supervisors)
- Assign staff to doctors
- Edit button visible only to admins
- Deactivated users cannot log in

### 9. Finance

**Income**
- View all payment transactions
- Breakdown by Cash, Card, Mobile Banking
- Filtered to current chamber

### 10. Reports

- **Patient Ledgers** — Per-patient financial summary
- **Patient Due Report** — All patients with outstanding dues
- **Inventory Report** — Stock by category and store

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Alt+N` (`⌥N` on a Mac) | New Patient |
| `Alt+A` (`⌥A` on a Mac) | New Appointment |
| `Ctrl+P` | Print (the browser's own) |
| `Ctrl+K` (`⌘K` on a Mac) | Find patient |

---

## Print Prescription

The prescription prints with:
- **Header**: Doctor info on left and right (or blank space for pre-printed pads)
- **Patient info**: ID, name, gender, age, blood group, phone, visit date, next visit
- **Left sidebar**: Chief complaint, medical history, on examination, investigation, diagnosis
- **Right content**: Rx symbol → medicines table (name, dose, meal, duration) → Advices → Next visit → Doctor signature

To configure the print layout:
1. Go to Settings → Chambers → Edit your chamber
2. Fill in Header Left, Header Right, and Footer using the rich text editor
3. Or check "Pre-printed pad" and set the blank space height

---

## Multi-Chamber Workflow

1. **Login** → Select chamber for today
2. All data automatically filters to that chamber
3. Switch chambers anytime via the navbar pill
4. Each chamber has independent:
   - Appointments
   - Bills & revenue
   - Inventory stock
   - Print layout

Patients are shared across all chambers.

---

## User Roles

| Role | Can Do |
|------|--------|
| **Admin** | Everything — manage users, chambers, settings, see all data |
| **Doctor** | Patients, appointments, prescriptions, billing, inventory, reports |
| **Staff** | Patients, appointments (for their assigned doctor) |
| **Supervisor** | Same as staff with broader visibility |

---

## Dark Mode

Click the sun/moon icon in the top navbar to toggle dark mode. Your preference is saved.

---

## Fullscreen Mode

Click the maximize icon in the navbar for distraction-free fullscreen. State persists across sessions.

---

## Database Backup

Use database-level backups: your host's automatic backups with point-in-time recovery, or a scheduled
`pg_dump --format=custom "$DATABASE_URL" > prescription-$(date +%F).dump`, stored encrypted off the server.
Restore with `pg_restore --clean -d "$DATABASE_URL" file.dump`, and test a restore monthly.

---

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Database**: PostgreSQL + Prisma ORM
- **Auth**: NextAuth.js v5
- **UI**: Tailwind CSS
- **Icons**: Lucide React
- **Rich Text**: Tiptap

---

## Scripts

```bash
npm run dev          # Start development server
npm run build        # Production build
npm run start        # Start production server
npm run lint         # Run ESLint
npm run db:generate  # Regenerate Prisma client
npm run db:push      # Push schema to database
npm run db:seed      # Seed demo data
npm run db:studio    # Open Prisma Studio (DB browser)
```

---

## License

MIT
