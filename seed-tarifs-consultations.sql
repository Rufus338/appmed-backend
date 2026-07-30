-- ==============================================================
-- Seed : Tarifs de consultation par département
-- Version : v5.7.2
-- Date : 30 juillet 2026
-- Usage : Remplacez {userId} par l'ID de votre établissement
--         Exécutez pour chaque établissement concerné
-- ==============================================================

-- ==============================================================
-- 1. TARIF PAR DÉFAUT : Consultation générale (sans département)
-- ==============================================================
-- Ce tarif sert de fallback quand aucun tarif spécialisé n'est trouvé
-- et pour les consultations sans département spécifique.
INSERT INTO tarif (user_id, type, categorie, code, libelle, prixHT, tauxTVA, prixTTC, isActive, created_at, updated_at)
SELECT
  {userId} AS user_id,
  'CONSULTATION_GENERALE' AS type,
  'CONSULTATION' AS categorie,
  'CONS-GEN' AS code,
  'Consultation générale' AS libelle,
  50.00 AS prixHT,
  16.00 AS tauxTVA,
  58.00 AS prixTTC,
  true AS isActive,
  NOW() AS created_at,
  NOW() AS updated_at
WHERE NOT EXISTS (
  SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-GEN'
);

-- ==============================================================
-- 2. TARIFS SPÉCIALISÉS PAR DÉPARTEMENT
-- ==============================================================
-- Chaque tarif est lié à un département via serviceConcerne.
-- Le système cherchera CONSULTATION_SPECIALISEE + serviceConcerne
-- lors de la création d'une consultation dans ce département.
-- ==============================================================

-- Médecine Interne
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-MEDINT', 'Consultation spécialisée - Médecine Interne', 'Consultation spécialisée en médecine interne', 80.00, 16.00, 92.80, 'Médecine Interne', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-MEDINT');

-- Pédiatrie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-PED', 'Consultation spécialisée - Pédiatrie', 'Consultation pédiatrique', 75.00, 16.00, 87.00, 'Pédiatrie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-PED');

-- Gynéco-Obstétrique
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-GYN', 'Consultation spécialisée - Gynéco-Obstétrique', 'Consultation gynécologique et obstétrique', 100.00, 16.00, 116.00, 'Gynéco-Obstétrique', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-GYN');

-- Chirurgie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-CHIR', 'Consultation spécialisée - Chirurgie', 'Consultation chirurgicale', 100.00, 16.00, 116.00, 'Chirurgie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-CHIR');

-- ORL
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-ORL', 'Consultation spécialisée - ORL', 'Consultation ORL', 70.00, 16.00, 81.20, 'ORL', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-ORL');

-- Ophtalmologie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-OPHT', 'Consultation spécialisée - Ophtalmologie', 'Consultation ophtalmologique', 80.00, 16.00, 92.80, 'Ophtalmologie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-OPHT');

-- Dermatologie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-DERM', 'Consultation spécialisée - Dermatologie', 'Consultation dermatologique', 70.00, 16.00, 81.20, 'Dermatologie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-DERM');

-- Neurologie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-NEURO', 'Consultation spécialisée - Neurologie', 'Consultation neurologique', 100.00, 16.00, 116.00, 'Neurologie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-NEURO');

-- Psychiatrie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-PSYCH', 'Consultation spécialisée - Psychiatrie', 'Consultation psychiatrique', 85.00, 16.00, 98.60, 'Psychiatrie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-PSYCH');

-- Oncologie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-ONCO', 'Consultation spécialisée - Oncologie', 'Consultation oncologique', 120.00, 16.00, 139.20, 'Oncologie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-ONCO');

-- Stomatologie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-STOM', 'Consultation spécialisée - Stomatologie', 'Consultation stomatologique', 60.00, 16.00, 69.60, 'Stomatologie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-STOM');

-- Dentisterie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-DENT', 'Consultation spécialisée - Dentisterie', 'Consultation dentaire', 50.00, 16.00, 58.00, 'Dentisterie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-DENT');

-- Kinésithérapie
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-KINE', 'Consultation spécialisée - Kinésithérapie', 'Consultation kinésithérapie', 50.00, 16.00, 58.00, 'Kinésithérapie', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-KINE');

-- Anesthésie-Réanimation (hospitalisation uniquement, pas de consultation)
-- => Pas de tarif consultation pour ce département

-- Urgences
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_URGENCE', 'CONSULTATION', 'CONS-URG', 'Consultation - Urgences', 'Consultation aux urgences', 150.00, 16.00, 174.00, 'Urgences', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-URG');

-- Autre (département générique)
INSERT INTO tarif (user_id, type, categorie, code, libelle, description, prixHT, tauxTVA, prixTTC, serviceConcerne, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SPECIALISEE', 'CONSULTATION', 'CONS-SPE-AUTRE', 'Consultation spécialisée - Autre', 'Consultation spécialisée pour département non classé', 70.00, 16.00, 81.20, 'Autre', true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SPE-AUTRE');

-- ==============================================================
-- 3. Tarif de suivi (consultation de contrôle)
-- ==============================================================
INSERT INTO tarif (user_id, type, categorie, code, libelle, prixHT, tauxTVA, prixTTC, isActive, created_at, updated_at)
SELECT {userId}, 'CONSULTATION_SUIVI', 'CONSULTATION', 'CONS-SUIVI', 'Consultation de suivi', 35.00, 16.00, 40.60, true, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM tarif WHERE user_id = {userId} AND code = 'CONS-SUIVI');

-- ==============================================================
-- VÉRIFICATION : lister les tarifs créés
-- ==============================================================
-- SELECT t.code, t.libelle, t.prixHT, t.serviceConcerne, d.name AS departement
-- FROM tarif t
-- LEFT JOIN department d ON d.name = t.serviceConcerne
-- WHERE t.user_id = {userId} AND t.type LIKE 'CONSULTATION%'
-- ORDER BY t.code;
