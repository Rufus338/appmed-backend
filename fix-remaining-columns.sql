ALTER TABLE tarif ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE assurance ADD COLUMN IF NOT EXISTS code varchar(50);
ALTER TABLE assurance ADD COLUMN IF NOT EXISTS "numeroContrat" varchar(100);
