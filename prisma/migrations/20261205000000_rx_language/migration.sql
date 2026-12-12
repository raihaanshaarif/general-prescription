-- Prescription language: each doctor writes medicine lines and advice in English or Bangla and
-- sees only that language's dose, meal, duration and advice items.
BEGIN;

ALTER TABLE "medicine_dosages"   ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "medicine_meals"     ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "medicine_durations" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "suggestions"        ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "users"              ADD COLUMN "rx_language" TEXT NOT NULL DEFAULT 'en';

ALTER TABLE "medicine_dosages"   ADD CONSTRAINT "medicine_dosages_language_check"   CHECK ("language" IN ('en', 'bn'));
ALTER TABLE "medicine_meals"     ADD CONSTRAINT "medicine_meals_language_check"     CHECK ("language" IN ('en', 'bn'));
ALTER TABLE "medicine_durations" ADD CONSTRAINT "medicine_durations_language_check" CHECK ("language" IN ('en', 'bn'));
ALTER TABLE "suggestions"        ADD CONSTRAINT "suggestions_language_check"        CHECK ("language" IN ('en', 'bn'));
ALTER TABLE "users"              ADD CONSTRAINT "users_rx_language_check"           CHECK ("rx_language" IN ('en', 'bn'));

-- Items already in the lists: anything with Bangla letters or digits is Bangla
UPDATE "medicine_dosages"   SET "language" = 'bn' WHERE "name" ~ '[ঀ-৿]';
UPDATE "medicine_meals"     SET "language" = 'bn' WHERE "name" ~ '[ঀ-৿]';
UPDATE "medicine_durations" SET "language" = 'bn' WHERE "name" ~ '[ঀ-৿]';
UPDATE "suggestions"        SET "language" = 'bn' WHERE "name" ~ '[ঀ-৿]';

-- The default sets, matched item for item. Only what isn't in the list yet is added.
INSERT INTO "medicine_dosages" ("name", "language")
SELECT v.name, v.language FROM (VALUES
  (1, '1+0+1', 'en'), (2, '1+1+1', 'en'), (3, '1+0+0', 'en'), (4, '0+0+1', 'en'), (5, '0+1+0', 'en'),
  (6, '1+1+0', 'en'), (7, '0+1+1', 'en'), (8, '1+1+1+1', 'en'), (9, '½+0+½', 'en'), (10, '2+0+2', 'en'),
  (11, 'As needed', 'en'),
  (21, '১+০+১', 'bn'), (22, '১+১+১', 'bn'), (23, '১+০+০', 'bn'), (24, '০+০+১', 'bn'), (25, '০+১+০', 'bn'),
  (26, '১+১+০', 'bn'), (27, '০+১+১', 'bn'), (28, '১+১+১+১', 'bn'), (29, '½+০+½', 'bn'), (30, '২+০+২', 'bn'),
  (31, 'প্রয়োজনে', 'bn')
) AS v(ord, name, language)
WHERE NOT EXISTS (SELECT 1 FROM "medicine_dosages" d WHERE lower(d."name") = lower(v.name))
ORDER BY v.ord;

INSERT INTO "medicine_meals" ("name", "language")
SELECT v.name, v.language FROM (VALUES
  (1, 'After Meal', 'en'), (2, 'Before Meal', 'en'), (3, 'With Meal', 'en'), (4, 'Empty Stomach', 'en'), (5, 'At Bedtime', 'en'),
  (11, 'খাবার পরে', 'bn'), (12, 'খাবার আগে', 'bn'), (13, 'খাবারের সাথে', 'bn'), (14, 'খালি পেটে', 'bn'), (15, 'রাতে ঘুমানোর আগে', 'bn')
) AS v(ord, name, language)
WHERE NOT EXISTS (SELECT 1 FROM "medicine_meals" m WHERE lower(m."name") = lower(v.name))
ORDER BY v.ord;

INSERT INTO "medicine_durations" ("name", "language")
SELECT v.name, v.language FROM (VALUES
  (1, 'Once', 'en'), (2, '1 day', 'en'), (3, '3 days', 'en'), (4, '5 days', 'en'), (5, '7 days', 'en'),
  (6, '10 days', 'en'), (7, '15 days', 'en'), (8, '1 month', 'en'), (9, '3 months', 'en'), (10, 'Continue', 'en'),
  (11, 'একবার', 'bn'), (12, '১ দিন', 'bn'), (13, '৩ দিন', 'bn'), (14, '৫ দিন', 'bn'), (15, '৭ দিন', 'bn'),
  (16, '১০ দিন', 'bn'), (17, '১৫ দিন', 'bn'), (18, '১ মাস', 'bn'), (19, '৩ মাস', 'bn'), (20, 'চলবে', 'bn')
) AS v(ord, name, language)
WHERE NOT EXISTS (SELECT 1 FROM "medicine_durations" d WHERE lower(d."name") = lower(v.name))
ORDER BY v.ord;

COMMIT;
