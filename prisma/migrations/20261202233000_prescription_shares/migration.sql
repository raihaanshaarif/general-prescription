-- CreateTable
CREATE TABLE "prescription_shares" (
    "id" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "appointment_id" INTEGER NOT NULL,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "views" INTEGER NOT NULL DEFAULT 0,
    "last_viewed_at" TIMESTAMP(3),

    CONSTRAINT "prescription_shares_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "prescription_shares_token_key" ON "prescription_shares"("token");

-- CreateIndex
CREATE INDEX "prescription_shares_appointment_id_idx" ON "prescription_shares"("appointment_id");

-- AddForeignKey
ALTER TABLE "prescription_shares" ADD CONSTRAINT "prescription_shares_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

