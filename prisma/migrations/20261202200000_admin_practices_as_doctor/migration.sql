-- An admin who also sees patients
ALTER TABLE "users" ADD COLUMN "practices_as_doctor" BOOLEAN NOT NULL DEFAULT false;
