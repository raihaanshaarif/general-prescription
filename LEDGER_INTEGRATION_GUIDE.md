# Phase 4: UI Components - Integration Guide

## Quick Start

To add the Patient Ledger Manager to the Appointment Editor:

### 1. Import Component
```typescript
import { PatientLedgerManager } from "@/components/ledger";
```

### 2. Add State
```typescript
const [ledgerManagerOpen, setLedgerManagerOpen] = useState(false);
```

### 3. Add Button
Place this button in your appointment editor (typically in the toolbar or patient info section):

```typescript
<button
  onClick={() => setLedgerManagerOpen(true)}
  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition flex items-center gap-2"
>
  <DollarSign size={16} />
  💰 Manage Patient Ledger
</button>
```

### 4. Add Component
```typescript
<PatientLedgerManager
  patientId={patientId}
  patientName={patientName}
  isOpen={ledgerManagerOpen}
  onClose={() => setLedgerManagerOpen(false)}
/>
```

## Component Hierarchy

```
PatientLedgerManager (Main container)
├── PatientLedgerCard (Overview tab)
├── BillsList (Bills tab)
│   ├── Bill item (expandable)
│   └── Recent payments
├── AgingReportView (Aging tab)
│   └── Aging categories
├── PaymentForm (Payment tab)
└── AdjustmentRequestModal (Modal)
```

## Features Overview

### PatientLedgerCard
- Shows financial summary at a glance
- Displays account status (active/suspended)
- Payment progress visualization
- Risk warnings for high due amounts

### BillsList
- Expandable bill details
- Recent payment history per bill
- Status badges (open/partial/settled/written-off)
- Overdue indicators with days count
- Quick payment recording

### PaymentForm
- Smart payment method selection
- Automatic receipt number generation
- Transaction reference fields for card/check/online
- Optional notes
- Validation and error handling

### AdjustmentRequestModal
- Request discounts, waivers, or corrections
- Detailed reason requirement
- Supporting notes
- Pending approval workflow

### AgingReportView
- Categorized bills by age
- Color-coded risk levels
- Summary metrics (total due, overdue %)
- Risk alert system

## API Endpoints Used

All components integrate with these endpoints:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/patient/[id]/ledger` | GET | Fetch ledger + bills + payments |
| `/api/bill/[id]/payment` | POST | Record payment |
| `/api/bill/[id]/adjustment` | POST | Request adjustment |
| `/api/bill-adjustment/[id]/approve` | PUT/DELETE | Approve/reject adjustment |
| `/api/patient/[id]/ledger/aging-report` | GET | Aging analysis |

## Styling

All components use Tailwind CSS with:
- Consistent color scheme
- Responsive design (mobile-friendly)
- Loading states (skeleton/pulse)
- Error states with helpful messages
- Success confirmations

## Data Flow

```
1. User opens PatientLedgerManager
   ↓
2. PatientLedgerCard fetches /api/patient/{id}/ledger
   ↓
3. BillsList displays bills with payment history
   ↓
4. User clicks "Record Payment"
   ↓
5. PaymentForm submits POST to /api/bill/{id}/payment
   ↓
6. Database transaction updates bill, ledger, and audit trail
   ↓
7. Success confirmation shown, data refreshes
```

## Integration Example

Here's a complete example for appointment-editor.tsx:

```typescript
"use client";

import { useState } from "react";
import { DollarSign } from "lucide-react";
import { PatientLedgerManager } from "@/components/ledger";

export function AppointmentEditor({ appointmentId, patientId, patientName }) {
  const [ledgerManagerOpen, setLedgerManagerOpen] = useState(false);

  return (
    <div>
      {/* Existing appointment editor content */}
      
      {/* Add this button to your toolbar/header */}
      <button
        onClick={() => setLedgerManagerOpen(true)}
        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition flex items-center gap-2"
      >
        <DollarSign size={16} />
        💰 Manage Patient Ledger
      </button>

      {/* Add this component */}
      <PatientLedgerManager
        patientId={patientId}
        patientName={patientName}
        isOpen={ledgerManagerOpen}
        onClose={() => setLedgerManagerOpen(false)}
      />
    </div>
  );
}
```

## What's Next

### Phase 2: Data Migration
Migrate existing billing data from old tables to Creative Ledger tables:
- Export current Billing records
- Create PatientLedger records
- Create Bill records from Billing + Prescription data
- Create PaymentTransaction records
- Validate checksums

### Phase 5-7: Rules, Error Handling, Testing
- Business rule enforcement (suspension criteria, collection policies)
- Comprehensive error handling
- Unit and integration tests
- Production hardening

## File Locations

All components created in: `/src/components/ledger/`

- `PatientLedgerCard.tsx` - Summary card
- `BillsList.tsx` - Bills list
- `PaymentForm.tsx` - Payment recording
- `AdjustmentRequestModal.tsx` - Adjustment requests
- `AgingReportView.tsx` - Aging analysis
- `PatientLedgerManager.tsx` - Main container
- `index.ts` - Barrel export

## Notes

- All components are client-side ("use client")
- Full TypeScript support
- Error boundaries and try-catch blocks
- Loading states for all async operations
- Responsive mobile-first design
- Accessibility considerations (labels, ARIA)
