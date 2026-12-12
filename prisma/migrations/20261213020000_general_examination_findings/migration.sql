-- General practice "On examination" findings in place of the dental ones the dental app shipped
DELETE FROM "examination_findings";
INSERT INTO "examination_findings" ("name", "category") VALUES
  ('Anaemia present', 'General'),
  ('Jaundice present', 'General'),
  ('Oedema present', 'General'),
  ('Dehydration present', 'General'),
  ('Lymph nodes enlarged', 'General'),
  ('Chest clear', 'Respiratory'),
  ('Crepitations heard', 'Respiratory'),
  ('Wheeze heard', 'Respiratory'),
  ('Heart sounds normal', 'Cardiovascular'),
  ('Murmur present', 'Cardiovascular'),
  ('Abdomen soft, non-tender', 'Abdomen'),
  ('Epigastric tenderness', 'Abdomen'),
  ('Liver palpable', 'Abdomen'),
  ('Throat congested', 'ENT'),
  ('Tonsils enlarged', 'ENT');
