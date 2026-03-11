-- Script de diagnostic pour vérifier les données staff et user

-- 1. Vérifier les utilisateurs (structures)
SELECT id, email, nom, role, isActive 
FROM user 
WHERE role = 'STRUCTURE' OR role = 'USER';

-- 2. Vérifier les staff et leurs associations
SELECT 
    s.id as staff_id,
    s.nom as staff_nom,
    s.email as staff_email,
    s.role as staff_role,
    s.userId as user_id_reference,
    u.id as user_id,
    u.nom as user_nom,
    u.email as user_email
FROM staff s
LEFT JOIN user u ON s.userId = u.id;

-- 3. Identifier les staff sans association
SELECT 
    s.id,
    s.nom,
    s.email,
    s.userId,
    'PROBLÈME: Staff sans utilisateur associé' as issue
FROM staff s
WHERE s.userId IS NULL OR s.userId NOT IN (SELECT id FROM user);

-- 4. Vérifier la structure de la table staff
PRAGMA table_info(staff); 