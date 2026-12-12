-- A wrong payment is reversed, not deleted.
ALTER TABLE "payment_transactions" ADD COLUMN "reversed_at" TIMESTAMP(3);
ALTER TABLE "payment_transactions" ADD COLUMN "reversed_by" INTEGER;
ALTER TABLE "payment_transactions" ADD COLUMN "reversal_reason" TEXT;
