-- Bangla is a prescription language again (Raihan, 2026-12-12): only medicine names stay English.
-- Puts back the Bangla dose, meal and duration sets an earlier migration removed, plus general advice.
INSERT INTO "medicine_dosages" ("name", "language")
SELECT v.name, 'bn' FROM (VALUES
  (1, '১+০+১'), (2, '১+১+১'), (3, '১+০+০'), (4, '০+০+১'), (5, '০+১+০'),
  (6, '১+১+০'), (7, '০+১+১'), (8, '১+১+১+১'), (9, '½+০+½'), (10, '২+০+২'), (11, 'প্রয়োজনে')
) AS v(ord, name)
WHERE NOT EXISTS (SELECT 1 FROM "medicine_dosages" d WHERE d."name" = v.name)
ORDER BY v.ord;

INSERT INTO "medicine_meals" ("name", "language")
SELECT v.name, 'bn' FROM (VALUES
  (1, 'খাবার পরে'), (2, 'খাবার আগে'), (3, 'খাবারের সাথে'), (4, 'খালি পেটে'), (5, 'রাতে ঘুমানোর আগে')
) AS v(ord, name)
WHERE NOT EXISTS (SELECT 1 FROM "medicine_meals" m WHERE m."name" = v.name)
ORDER BY v.ord;

INSERT INTO "medicine_durations" ("name", "language")
SELECT v.name, 'bn' FROM (VALUES
  (1, 'একবার'), (2, '১ দিন'), (3, '৩ দিন'), (4, '৫ দিন'), (5, '৭ দিন'),
  (6, '১০ দিন'), (7, '১৫ দিন'), (8, '১ মাস'), (9, '৩ মাস'), (10, 'চলবে')
) AS v(ord, name)
WHERE NOT EXISTS (SELECT 1 FROM "medicine_durations" d WHERE d."name" = v.name)
ORDER BY v.ord;

INSERT INTO "suggestions" ("name", "type", "language")
SELECT v.name, v.type, 'bn' FROM (VALUES
  (1, 'পর্যাপ্ত বিশ্রাম নিন', 'general'),
  (2, 'প্রচুর পানি পান করুন', 'general'),
  (3, 'তৈলাক্ত ও ঝাল খাবার এড়িয়ে চলুন', 'dietary'),
  (4, 'লবণ কম খান', 'dietary'),
  (5, 'ধূমপান করবেন না', 'lifestyle'),
  (6, 'প্রতিদিন ৩০ মিনিট হাঁটুন', 'lifestyle'),
  (7, '৭ দিন পর আবার দেখা করুন', 'follow_up')
) AS v(ord, name, type)
WHERE NOT EXISTS (SELECT 1 FROM "suggestions" s WHERE s."name" = v.name AND s."license_id" IS NULL)
ORDER BY v.ord;
