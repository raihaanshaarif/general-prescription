-- Investigations can name the teeth (or jaw) they apply to, e.g. an IOPA X-ray of 36 and 37.

-- 1. Master list: which investigations ask for teeth or a jaw in the prescription editor.
ALTER TABLE "investigations" ADD COLUMN "tooth_mode" TEXT NOT NULL DEFAULT 'none';
UPDATE "investigations" SET "tooth_mode" = 'teeth'
  WHERE "name" ~* '(periapical|iopa|bitewing|bite-wing|cbct|vitality|rvg)';
UPDATE "investigations" SET "tooth_mode" = 'jaw'
  WHERE "name" ~* 'occlusal';

-- 2. Prescriptions: TEXT[] of names becomes JSONB [{ "name": ..., "teeth": [] }], keeping order.
ALTER TABLE "prescriptions" ADD COLUMN "investigations_json" JSONB NOT NULL DEFAULT '[]';
UPDATE "prescriptions" p SET "investigations_json" = COALESCE(
  (SELECT jsonb_agg(jsonb_build_object('name', t.name, 'teeth', '[]'::jsonb) ORDER BY t.ord)
     FROM unnest(p."investigations") WITH ORDINALITY AS t(name, ord)
    WHERE btrim(t.name) <> ''),
  '[]'::jsonb
);
ALTER TABLE "prescriptions" DROP COLUMN "investigations";
ALTER TABLE "prescriptions" RENAME COLUMN "investigations_json" TO "investigations";
