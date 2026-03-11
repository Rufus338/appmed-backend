# 🚨 Résolution du problème "Compte non associé à une structure"

## 🚨 Problème Identifié

```json
{
    "statusCode": 401,
    "message": "Compte non associé à une structure"
}
```

Cette erreur se produit quand un membre du staff existe dans la base de données mais n'est pas correctement lié à un utilisateur (structure).

## 🔍 Diagnostic

### Étape 1 : Vérifier la base de données

Exécutez le script SQL de diagnostic :

```bash
# Utiliser le fichier SQL fourni
psql -d votre_base -f fix-staff-user-association.sql
```

Ou exécutez directement ces requêtes :

```sql
-- Vérifier les staff sans association
SELECT 
    s.id as staff_id,
    s.email,
    s.nom,
    s."userId" as user_id_column,
    u.id as actual_user_id
FROM staff s
LEFT JOIN "user" u ON s."userId" = u.id
WHERE s."userId" IS NULL OR u.id IS NULL;
```

### Étape 2 : Lister les utilisateurs disponibles

```sql
SELECT id, email, username, "isActive" 
FROM "user" 
WHERE "isActive" = true
ORDER BY id;
```

## 🛠️ Solutions

### Solution 1 : Correction SQL Manuelle

Si vous avez des utilisateurs existants :

```sql
-- Associer le staff à un utilisateur existant
UPDATE staff 
SET "userId" = 1  -- Remplacez par l'ID d'un user existant
WHERE email = 'admin@hopital.com';
```

### Solution 2 : Script Node.js Automatique

```bash
# Créer un utilisateur test et un staff associé
node create-test-staff.js

# Ou corriger les staff existants
node create-test-staff.js fix
```

### Solution 3 : Création Manuelle via l'API

1. **Créer d'abord un utilisateur (structure) :**

```bash
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "hopital.test@example.com",
    "password": "TestPassword123",
    "nom": "Hôpital de Test",
    "prenom": "Centre Médical"
  }'
```

2. **Se connecter en tant qu'utilisateur :**

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "hopital.test@example.com",
    "password": "TestPassword123"
  }'
```

3. **Créer le staff avec le token obtenu :**

```bash
curl -X POST http://localhost:3000/staff/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer VOTRE_TOKEN" \
  -d '{
    "nom": "Admin",
    "prenom": "Principal",
    "email": "admin@hopital.com",
    "password": "AdminPass123",
    "role": "ADMIN_LOCAL"
  }'
```

## 🧪 Test de Validation

Après la correction, testez la connexion :

```bash
curl -X POST http://localhost:3000/staff/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hopital.com",
    "password": "AdminPass123"
  }'
```

Réponse attendue :
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "staff": {
    "id": 1,
    "nom": "Admin",
    "email": "admin@hopital.com",
    "role": "ADMIN_LOCAL"
  }
}
```

## 🔧 Prévention

### 1. Toujours créer le staff via l'API

Ne créez jamais de staff directement en base de données. Utilisez toujours l'endpoint `/staff/register` avec un utilisateur connecté.

### 2. Validation de l'intégrité

Ajoutez cette contrainte de base de données :

```sql
-- Ajouter une contrainte de clé étrangère si elle n'existe pas
ALTER TABLE staff 
ADD CONSTRAINT fk_staff_user 
FOREIGN KEY ("userId") REFERENCES "user"(id) 
ON DELETE CASCADE;
```

### 3. Script de vérification régulière

Créez un job qui vérifie régulièrement l'intégrité :

```sql
-- Requête à exécuter périodiquement
SELECT COUNT(*) as staff_orphelins
FROM staff s
LEFT JOIN "user" u ON s."userId" = u.id
WHERE s."userId" IS NULL OR u.id IS NULL;
```

## 📝 Logs de Débogage

Pour activer les logs de débogage dans le StaffService :

```typescript
// Dans src/staff/staff.service.ts, la ligne 58 affiche déjà :
this.logger.debug(`Staff trouvé: ID=${staff.id}, Email=${staff.email}, UserID=${staff.user?.id || 'NULL'}`);
```

Vérifiez les logs de votre application pour voir les détails de l'erreur.

## ✅ Checklist de Résolution

- [ ] Vérifier que le staff existe dans la base de données
- [ ] Vérifier qu'au moins un utilisateur actif existe
- [ ] Associer le staff à un utilisateur via SQL ou script
- [ ] Tester la connexion staff
- [ ] Vérifier que le token contient bien `userId`
- [ ] Tester l'accès aux routes protégées

## 🆘 En Cas d'Échec

Si les solutions ci-dessus ne fonctionnent pas :

1. Vérifiez la structure de votre base de données
2. Assurez-vous que les migrations ont été exécutées
3. Vérifiez les logs d'erreur détaillés
4. Contactez l'équipe de développement avec :
   - Les logs d'erreur complets
   - Le résultat des requêtes de diagnostic
   - La structure de vos tables `staff` et `user`
