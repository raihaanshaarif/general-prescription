-- AlterTable
ALTER TABLE "billings" ALTER COLUMN "total" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "discount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "paid" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "transaction_history" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "inventory_items" ALTER COLUMN "price" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "patient_ledgers" ALTER COLUMN "total_billed_amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "total_paid_amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "total_written_off_amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "total_due_amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "bills" ALTER COLUMN "subtotal" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "discount_value" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "net_amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "paid_amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "due_amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "payment_transactions" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "bill_adjustments" ALTER COLUMN "adjustment_amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "write_offs" ALTER COLUMN "total_amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "ledger_audits" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "previous_balance" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "new_balance" SET DATA TYPE DECIMAL(12,2);

