-- 📋 Script SQL pour récupérer les IDs numériques du staff
-- Usage: Exécuter dans votre client PostgreSQL (pgAdmin, DBeaver, psql, etc.)

SELECT 
    id,
    "publicId",
    nom,
    prenom,
    email,
    role,
    "positionTitle",
    matricule
FROM staff
WHERE "isDeleted" = false
ORDER BY id;

-- Résultat attendu (exemple):
-- id | publicId                              | nom      | prenom   | email                        | role        | positionTitle | matricule
-- ---|---------------------------------------|----------|----------|------------------------------|-------------|---------------|-----------
-- 1  | 80cad01a-dc9c-4c60-a7f0-45fe50ab3bc6 | Pharmacien| Jean     | pharmacien.test@example.com  | PHARMACIEN  | Pharmacien... | PHARM-001
-- 2  | af70b965-cd0d-4c5f-b69d-d3c2357de5ca | Masanka  | Tryphene  | tryphemasank@gmail.com       | ADMIN_LOCAL | Administrateur| 222333
-- 3  | de7baf45-7591-4d18-ad2b-ed9b95bbb817 | Admin    | Local     | admin.local@hopital-central.com| ADMIN_LOCAL | Non spécifié | AUTO-4
-- 4  | 524d4ea0-6266-44b0-8910-7c849ab028cf | Martin   | Marie     | marie.martin@hopital-central.com| INFIRMIER  | Non spécifié | AUTO-3
-- 5  | d29e8aa3-950d-4672-b992-2282026efc1c | Dupont   | Jean      | jean.dupont@hopital-central.com| SECRETAIRE | Non spécifié | AUTO-2
-- 6  | f7a4d174-c1f0-4d4a-93da-a195565c8881 | Mutombo  | Rufus     | rufus.mutombo@hopital-central.com| MEDECIN   | Non spécifié | AUTO-1

-- 📝 Note: Utilisez la colonne "id" (numérique) dans vos requêtes POST /periodic-schedules/{id}/days

