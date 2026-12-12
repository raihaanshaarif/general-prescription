-- Billing clinics: invoices, payments applied to them (oldest first, extra kept as credit),
-- and the platform's company details for invoices. No VAT.
BEGIN;

ALTER TABLE "platform_settings" ADD COLUMN "company_name" TEXT,
ADD COLUMN "company_address" TEXT,
ADD COLUMN "company_phone" TEXT,
ADD COLUMN "company_email" TEXT,
ADD COLUMN "payment_note" TEXT,
ADD COLUMN "invoice_due_days" INTEGER NOT NULL DEFAULT 7;

CREATE TABLE "platform_invoices" (
    "id" SERIAL NOT NULL,
    "invoice_no" INTEGER NOT NULL,
    "license_id" INTEGER NOT NULL,
    "subscription_id" INTEGER,
    "issue_date" TIMESTAMP(3) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "voided_at" TIMESTAMP(3),
    "void_reason" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_invoices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "platform_payments" (
    "id" SERIAL NOT NULL,
    "receipt_no" INTEGER NOT NULL,
    "license_id" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "allocated" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "method" TEXT NOT NULL DEFAULT 'Cash',
    "reference" TEXT,
    "note" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversed_at" TIMESTAMP(3),
    "reversed_by" INTEGER,
    "reverse_reason" TEXT,

    CONSTRAINT "platform_payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "platform_payment_allocations" (
    "id" SERIAL NOT NULL,
    "payment_id" INTEGER NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_payment_allocations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "platform_invoices_invoice_no_key" ON "platform_invoices"("invoice_no");
CREATE UNIQUE INDEX "platform_invoices_subscription_id_key" ON "platform_invoices"("subscription_id");
CREATE INDEX "platform_invoices_license_id_issue_date_idx" ON "platform_invoices"("license_id", "issue_date");
CREATE INDEX "platform_invoices_issue_date_idx" ON "platform_invoices"("issue_date");
CREATE UNIQUE INDEX "platform_payments_receipt_no_key" ON "platform_payments"("receipt_no");
CREATE INDEX "platform_payments_license_id_date_idx" ON "platform_payments"("license_id", "date");
CREATE INDEX "platform_payments_date_idx" ON "platform_payments"("date");
CREATE UNIQUE INDEX "platform_payment_allocations_payment_id_invoice_id_key" ON "platform_payment_allocations"("payment_id", "invoice_id");
CREATE INDEX "platform_payment_allocations_invoice_id_idx" ON "platform_payment_allocations"("invoice_id");

ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "platform_payments" ADD CONSTRAINT "platform_payments_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "platform_payment_allocations" ADD CONSTRAINT "platform_payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "platform_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "platform_payment_allocations" ADD CONSTRAINT "platform_payment_allocations_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "platform_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
