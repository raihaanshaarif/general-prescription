-- Investigations the chamber can do itself (e.g. a portable X-ray) and what it charges for one
ALTER TABLE "investigations" ADD COLUMN "in_chamber" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "investigations" ADD COLUMN "price" DECIMAL(12,2) NOT NULL DEFAULT 0;
