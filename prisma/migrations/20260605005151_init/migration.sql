-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('superadmin', 'admin', 'doctor', 'staff', 'supervisor');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('Pending', 'Confirmed', 'InProgress', 'Completed', 'Cancelled');

-- CreateEnum
CREATE TYPE "BillingType" AS ENUM ('investigation', 'treatment_plan');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('Cash', 'Card', 'MobileBanking');

-- CreateTable
CREATE TABLE "app_license" (
    "id" SERIAL NOT NULL,
    "app_name" TEXT NOT NULL DEFAULT 'Dental Management System',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "plan" TEXT NOT NULL DEFAULT 'trial',
    "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiry_date" TIMESTAMP(3),
    "max_users" INTEGER,
    "max_chambers" INTEGER,
    "disabled_message" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_license_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chambers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "print_header_left" TEXT,
    "print_header_right" TEXT,
    "print_footer" TEXT,
    "print_header_disabled" BOOLEAN NOT NULL DEFAULT false,
    "print_header_height" INTEGER,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chambers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_chambers" (
    "id" SERIAL NOT NULL,
    "doctor_id" INTEGER NOT NULL,
    "chamber_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctor_chambers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "picture" TEXT DEFAULT 'default-avatar.png',
    "user_type" "UserType" NOT NULL,
    "designation" TEXT,
    "doctor_id" INTEGER,
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "subscription_plan" TEXT DEFAULT 'free',
    "subscription_expiration" TIMESTAMP(3),
    "current_login" TEXT,
    "last_login" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "gender" TEXT,
    "date_of_birth" TIMESTAMP(3),
    "age_years" INTEGER,
    "blood_group" TEXT,
    "address" TEXT,
    "occupation" TEXT,
    "picture" TEXT DEFAULT 'default-patient.png',
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "doctor_id" INTEGER NOT NULL,
    "chamber_id" INTEGER,
    "datetime" TIMESTAMP(3) NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'Pending',
    "department" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" SERIAL NOT NULL,
    "appointment_id" INTEGER NOT NULL,
    "chief_complaints" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "systemic_alerts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dental_history" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "investigations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "diagnosis" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "treatment_plans" JSONB,
    "medicines" JSONB,
    "medicine_history" JSONB,
    "suggestions" JSONB,
    "teeth_drawing" TEXT,
    "teeth_type" TEXT DEFAULT 'Permanent',
    "department" JSONB,
    "plan_records" JSONB,
    "next_visit_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billings" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "chamber_id" INTEGER,
    "appointment_id" INTEGER,
    "type" "BillingType" NOT NULL,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_history" (
    "id" SERIAL NOT NULL,
    "billing_id" INTEGER NOT NULL,
    "chamber_id" INTEGER,
    "amount" DOUBLE PRECISION NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_plan_records" (
    "id" SERIAL NOT NULL,
    "appointment_id" INTEGER NOT NULL,
    "patient_diagnosis_index" TEXT NOT NULL,
    "teeth_position" TEXT NOT NULL,
    "teeth_number" TEXT NOT NULL,
    "record_detail" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "treatment_plan_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prosthodontics" (
    "id" SERIAL NOT NULL,
    "appointment_id" INTEGER NOT NULL,
    "data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prosthodontics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_templates" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'medicine',
    "medicines" JSONB,
    "suggestions" JSONB,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescription_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_logs" (
    "id" SERIAL NOT NULL,
    "appointment_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "old_value" TEXT,
    "new_value" TEXT,
    "user_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chief_complaints" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "chief_complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "systemic_alerts" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "systemic_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dental_history" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "dental_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investigations" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "investigations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diagnosis" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "diagnosis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_plans" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "treatment_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_plan_records_sets" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'plan',

    CONSTRAINT "treatment_plan_records_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicines" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "generic_name" TEXT,
    "company" TEXT,

    CONSTRAINT "medicines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicine_dosages" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "medicine_dosages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suggestions" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,

    CONSTRAINT "suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "inventory_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_stores" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "inventory_stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_suppliers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,

    CONSTRAINT "inventory_suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_items" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "chamber_id" INTEGER,
    "category_id" INTEGER,
    "store_id" INTEGER,
    "supplier_id" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "unit" TEXT,
    "price" DOUBLE PRECISION DEFAULT 0,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_issued" (
    "id" SERIAL NOT NULL,
    "item_id" INTEGER NOT NULL,
    "chamber_id" INTEGER,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT,
    "issued_to" TEXT,
    "issued_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_issued_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "company_name" TEXT NOT NULL DEFAULT 'Dental Clinic',
    "company_tagline" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "print_header" TEXT,
    "print_header_left" TEXT,
    "print_header_right" TEXT,
    "print_footer" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_ledgers" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "total_billed_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_paid_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_written_off_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_due_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "account_status" TEXT NOT NULL DEFAULT 'active',
    "suspension_reason" TEXT,
    "suspended_until" TIMESTAMP(3),
    "last_reminder_sent_at" TIMESTAMP(3),
    "reminder_email_sent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patient_ledgers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bills" (
    "id" SERIAL NOT NULL,
    "bill_number" TEXT NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "ledger_id" INTEGER NOT NULL,
    "appointment_id" INTEGER,
    "treatment_type" TEXT NOT NULL,
    "treatment_teeth" TEXT,
    "treatment_description" TEXT NOT NULL,
    "treatment_start_date" TIMESTAMP(3) NOT NULL,
    "treatment_end_date" TIMESTAMP(3),
    "treatment_status" TEXT NOT NULL DEFAULT 'pending',
    "subtotal" DOUBLE PRECISION NOT NULL,
    "discount_type" TEXT NOT NULL DEFAULT 'fixed',
    "discount_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "net_amount" DOUBLE PRECISION NOT NULL,
    "paid_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "due_amount" DOUBLE PRECISION NOT NULL,
    "bill_status" TEXT NOT NULL DEFAULT 'open',
    "is_overdue" BOOLEAN NOT NULL DEFAULT false,
    "overdue_since_date" TIMESTAMP(3),
    "days_overdue" INTEGER NOT NULL DEFAULT 0,
    "due_date" TIMESTAMP(3),
    "settled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" SERIAL NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "bill_id" INTEGER NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "ledger_id" INTEGER NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "payment_method" TEXT NOT NULL,
    "payment_date" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "transaction_ref" TEXT,
    "recorded_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_adjustments" (
    "id" SERIAL NOT NULL,
    "adjustment_number" TEXT NOT NULL,
    "bill_id" INTEGER NOT NULL,
    "ledger_id" INTEGER NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "adjustment_type" TEXT NOT NULL,
    "adjustment_amount" DOUBLE PRECISION NOT NULL,
    "adjustment_reason" TEXT NOT NULL,
    "requested_by" INTEGER NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "approved_by" INTEGER,
    "approved_at" TIMESTAMP(3),
    "approval_notes" TEXT,
    "effective_date" TIMESTAMP(3),
    "implemented_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bill_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "write_offs" (
    "id" SERIAL NOT NULL,
    "write_off_number" TEXT NOT NULL,
    "ledger_id" INTEGER NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "total_amount" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "requested_by" INTEGER NOT NULL,
    "approved_by" INTEGER NOT NULL,
    "approved_at" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "external_ref" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "write_offs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_audits" (
    "id" SERIAL NOT NULL,
    "ledger_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "previous_balance" DOUBLE PRECISION NOT NULL,
    "new_balance" DOUBLE PRECISION NOT NULL,
    "related_bill_id" INTEGER,
    "related_payment_id" INTEGER,
    "related_adjustment_id" INTEGER,
    "details" TEXT,
    "performed_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "doctor_chambers_doctor_id_chamber_id_key" ON "doctor_chambers"("doctor_id", "chamber_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "patients_name_idx" ON "patients"("name");

-- CreateIndex
CREATE INDEX "patients_phone_idx" ON "patients"("phone");

-- CreateIndex
CREATE INDEX "patients_created_by_idx" ON "patients"("created_by");

-- CreateIndex
CREATE INDEX "appointments_chamber_id_idx" ON "appointments"("chamber_id");

-- CreateIndex
CREATE INDEX "appointments_doctor_id_idx" ON "appointments"("doctor_id");

-- CreateIndex
CREATE INDEX "appointments_patient_id_idx" ON "appointments"("patient_id");

-- CreateIndex
CREATE INDEX "appointments_datetime_idx" ON "appointments"("datetime");

-- CreateIndex
CREATE INDEX "appointments_status_idx" ON "appointments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "prescriptions_appointment_id_key" ON "prescriptions"("appointment_id");

-- CreateIndex
CREATE INDEX "billings_patient_id_idx" ON "billings"("patient_id");

-- CreateIndex
CREATE INDEX "billings_chamber_id_idx" ON "billings"("chamber_id");

-- CreateIndex
CREATE INDEX "billings_type_idx" ON "billings"("type");

-- CreateIndex
CREATE INDEX "billings_created_at_idx" ON "billings"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "prosthodontics_appointment_id_key" ON "prosthodontics"("appointment_id");

-- CreateIndex
CREATE INDEX "prescription_templates_created_by_type_idx" ON "prescription_templates"("created_by", "type");

-- CreateIndex
CREATE INDEX "inventory_items_chamber_id_idx" ON "inventory_items"("chamber_id");

-- CreateIndex
CREATE INDEX "inventory_items_name_idx" ON "inventory_items"("name");

-- CreateIndex
CREATE UNIQUE INDEX "settings_user_id_key" ON "settings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "patient_ledgers_patient_id_key" ON "patient_ledgers"("patient_id");

-- CreateIndex
CREATE INDEX "patient_ledgers_patient_id_idx" ON "patient_ledgers"("patient_id");

-- CreateIndex
CREATE INDEX "patient_ledgers_account_status_idx" ON "patient_ledgers"("account_status");

-- CreateIndex
CREATE INDEX "patient_ledgers_total_due_amount_idx" ON "patient_ledgers"("total_due_amount");

-- CreateIndex
CREATE UNIQUE INDEX "bills_bill_number_key" ON "bills"("bill_number");

-- CreateIndex
CREATE INDEX "bills_patient_id_idx" ON "bills"("patient_id");

-- CreateIndex
CREATE INDEX "bills_ledger_id_idx" ON "bills"("ledger_id");

-- CreateIndex
CREATE INDEX "bills_bill_status_idx" ON "bills"("bill_status");

-- CreateIndex
CREATE INDEX "bills_is_overdue_idx" ON "bills"("is_overdue");

-- CreateIndex
CREATE INDEX "bills_created_at_idx" ON "bills"("created_at");

-- CreateIndex
CREATE INDEX "bills_appointment_id_idx" ON "bills"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_receipt_number_key" ON "payment_transactions"("receipt_number");

-- CreateIndex
CREATE INDEX "payment_transactions_bill_id_idx" ON "payment_transactions"("bill_id");

-- CreateIndex
CREATE INDEX "payment_transactions_patient_id_idx" ON "payment_transactions"("patient_id");

-- CreateIndex
CREATE INDEX "payment_transactions_ledger_id_idx" ON "payment_transactions"("ledger_id");

-- CreateIndex
CREATE INDEX "payment_transactions_payment_date_idx" ON "payment_transactions"("payment_date");

-- CreateIndex
CREATE INDEX "payment_transactions_payment_method_idx" ON "payment_transactions"("payment_method");

-- CreateIndex
CREATE UNIQUE INDEX "bill_adjustments_adjustment_number_key" ON "bill_adjustments"("adjustment_number");

-- CreateIndex
CREATE INDEX "bill_adjustments_bill_id_idx" ON "bill_adjustments"("bill_id");

-- CreateIndex
CREATE INDEX "bill_adjustments_patient_id_idx" ON "bill_adjustments"("patient_id");

-- CreateIndex
CREATE INDEX "bill_adjustments_ledger_id_idx" ON "bill_adjustments"("ledger_id");

-- CreateIndex
CREATE INDEX "bill_adjustments_status_idx" ON "bill_adjustments"("status");

-- CreateIndex
CREATE INDEX "bill_adjustments_adjustment_type_idx" ON "bill_adjustments"("adjustment_type");

-- CreateIndex
CREATE UNIQUE INDEX "write_offs_write_off_number_key" ON "write_offs"("write_off_number");

-- CreateIndex
CREATE INDEX "write_offs_ledger_id_idx" ON "write_offs"("ledger_id");

-- CreateIndex
CREATE INDEX "write_offs_patient_id_idx" ON "write_offs"("patient_id");

-- CreateIndex
CREATE INDEX "write_offs_category_idx" ON "write_offs"("category");

-- CreateIndex
CREATE INDEX "ledger_audits_ledger_id_idx" ON "ledger_audits"("ledger_id");

-- CreateIndex
CREATE INDEX "ledger_audits_action_idx" ON "ledger_audits"("action");

-- CreateIndex
CREATE INDEX "ledger_audits_created_at_idx" ON "ledger_audits"("created_at");

-- AddForeignKey
ALTER TABLE "doctor_chambers" ADD CONSTRAINT "doctor_chambers_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_chambers" ADD CONSTRAINT "doctor_chambers_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billings" ADD CONSTRAINT "billings_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billings" ADD CONSTRAINT "billings_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_history" ADD CONSTRAINT "transaction_history_billing_id_fkey" FOREIGN KEY ("billing_id") REFERENCES "billings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_history" ADD CONSTRAINT "transaction_history_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_plan_records" ADD CONSTRAINT "treatment_plan_records_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prosthodontics" ADD CONSTRAINT "prosthodontics_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_templates" ADD CONSTRAINT "prescription_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "inventory_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "inventory_stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "inventory_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issued" ADD CONSTRAINT "stock_issued_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issued" ADD CONSTRAINT "stock_issued_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_ledgers" ADD CONSTRAINT "patient_ledgers_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_ledger_id_fkey" FOREIGN KEY ("ledger_id") REFERENCES "patient_ledgers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_ledger_id_fkey" FOREIGN KEY ("ledger_id") REFERENCES "patient_ledgers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_adjustments" ADD CONSTRAINT "bill_adjustments_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_adjustments" ADD CONSTRAINT "bill_adjustments_ledger_id_fkey" FOREIGN KEY ("ledger_id") REFERENCES "patient_ledgers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_adjustments" ADD CONSTRAINT "bill_adjustments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "write_offs" ADD CONSTRAINT "write_offs_ledger_id_fkey" FOREIGN KEY ("ledger_id") REFERENCES "patient_ledgers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "write_offs" ADD CONSTRAINT "write_offs_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_audits" ADD CONSTRAINT "ledger_audits_ledger_id_fkey" FOREIGN KEY ("ledger_id") REFERENCES "patient_ledgers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
