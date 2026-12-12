-- The doctor or admin who owns a branch
ALTER TABLE "chambers" ADD COLUMN "owner_id" INTEGER;
ALTER TABLE "chambers" ADD CONSTRAINT "chambers_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
