-- Script pour vérifier si l'utilisateur existe dans la base de données
-- Usage: psql -U postgres -d appmed_db -f scripts/check-user.sql

-- Vérifier dans la table staff
SELECT 
    id,
    email,
    nom,
    prenom,
    role,
    "isActive",
    "isDeleted",
    "user"."id" as user_id,
    "user"."email" as user_email,
    "user"."legalName" as structure_name
FROM staff
LEFT JOIN "user" ON staff."userId" = "user"."id"
WHERE LOWER(email) = LOWER('rufus.mutombo@hopital-central.com');

-- Vérifier dans la table user
SELECT 
    id,
    email,
    username,
    "legalName",
    "structureType",
    "isActive",
    "isDeleted"
FROM "user"
WHERE LOWER(email) = LOWER('rufus.mutombo@hopital-central.com');

-- Compter tous les staff
SELECT COUNT(*) as total_staff FROM staff WHERE "isDeleted" = false;

-- Compter tous les users
SELECT COUNT(*) as total_users FROM "user" WHERE "isDeleted" = false;

