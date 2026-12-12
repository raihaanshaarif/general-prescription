-- Meal timing and duration options for the medicine form, editable in Settings > Prescription Data.
CREATE TABLE "medicine_meals" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "medicine_meals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "medicine_durations" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "medicine_durations_pkey" PRIMARY KEY ("id")
);

-- Starting options (previously hardcoded in the medicine form). "খাবার পরে" is the default.
INSERT INTO "medicine_meals" ("name") VALUES
  ('খাবার পরে'),
  ('খাবার আগে'),
  ('খাবারের সাথে'),
  ('খালি পেটে'),
  ('রাতে ঘুমানোর আগে'),
  ('After Meal'),
  ('Before Meal');

INSERT INTO "medicine_durations" ("name") VALUES
  ('Once'),
  ('1 day'),
  ('3 days'),
  ('5 days'),
  ('7 days'),
  ('10 days'),
  ('15 days'),
  ('1 month'),
  ('3 months'),
  ('Continue'),
  ('৩ দিন'),
  ('৫ দিন'),
  ('৭ দিন'),
  ('১০ দিন'),
  ('১৫ দিন'),
  ('১ মাস'),
  ('চলবে');
