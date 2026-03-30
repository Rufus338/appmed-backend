# 🔧 Résolution du Problème de Connexion

## Problème
La connexion via `http://localhost:3000/api/auth/unified-login` ne fonctionne toujours pas.

## ✅ Corrections Déjà Appliquées

1. ✅ **StaffGuard** - Préserve `req.user` au lieu de l'écraser
2. ✅ **Standardisation req.user** - Fallback partout
3. ✅ **JwtStrategy** - Retourne toujours `sub`
4. ✅ **StaffService.findByEmail()** - Filtre par `isActive` et `isDeleted`

## 🔍 Points à Vérifier (Dans l'Ordre)

### 1. Vérifier les Logs du Serveur ⚠️ **PRIORITÉ #1**

**Action** : Regardez les logs du serveur quand vous tentez de vous connecter.

**Messages à chercher** :
```
[UNIFIED-LOGIN] Tentative de connexion unifiée pour: ...
[FIND-STAFF] Recherche staff avec email: ...
[FIND-USER] Recherche user avec email: ...
[LOGIN-STAFF] Début authentification staff: ...
[LOGIN-STAFF] ✅ Mot de passe valide
[LOGIN-STAFF] ❌ Mot de passe incorrect
```

**Si vous voyez** :
- `[UNIFIED-LOGIN] ❌ Aucun staff trouvé` → Vérifiez la base de données
- `[LOGIN-STAFF] ❌ Mot de passe incorrect` → Problème de mot de passe
- `[LOGIN-STAFF] ❌ Staff n'est pas associé à une structure` → Problème de relation user
- `[LOGIN-STAFF] ❌ Compte inactif ou supprimé` → Vérifiez isActive/isDeleted

---

### 2. Vérifier la Base de Données ⚠️ **PRIORITÉ #2**

**Action** : Exécutez le script SQL de vérification

```powershell
psql -U postgres -d appmed_db -f scripts/check-user.sql
```

**Vérifiez que** :
- ✅ L'utilisateur existe dans la table `staff` ou `user`
- ✅ `isActive = true`
- ✅ `isDeleted = false`
- ✅ Le staff a une relation `user` valide (si c'est un staff)
- ✅ Le champ `email` correspond exactement (case-insensitive)

**Si le staff n'a pas de relation user** :
```sql
-- Vérifier la relation
SELECT s.id, s.email, s."userId", u.id as user_id, u.email as user_email
FROM staff s
LEFT JOIN "user" u ON s."userId" = u.id
WHERE LOWER(s.email) = LOWER('votre@email.com');
```

**Si `userId` est NULL** :
```sql
-- Corriger la relation (remplacer X par l'ID du user)
UPDATE staff SET "userId" = X WHERE email = 'votre@email.com';
```

---

### 3. Vérifier le Mot de Passe ⚠️ **PRIORITÉ #3**

**Problème possible** : Le mot de passe dans la base de données n'est pas hashé correctement.

**Vérification** :
- Le mot de passe doit être hashé avec bcrypt
- Le hash doit commencer par `$2a$`, `$2b$`, ou `$2y$`

**Si le mot de passe n'est pas hashé** :
1. Utilisez un script pour hasher le mot de passe
2. Mettez à jour la base de données

**Test** : Essayez de vous connecter avec un autre compte pour voir si le problème est spécifique à cet utilisateur.

---

### 4. Vérifier les Variables d'Environnement

**Action** : Vérifiez votre fichier `.env`

**Variables requises** :
```env
JWT_SECRET=votre_secret_minimum_32_caracteres
JWT_EXPIRES_IN=1h
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=votre_mot_de_passe
DATABASE_NAME=appmed_db
```

**Si JWT_SECRET n'est pas défini** :
- Le serveur devrait afficher un warning au démarrage
- Vérifiez les logs du serveur au démarrage

---

### 5. Vérifier la Connexion à la Base de Données

**Action** : Vérifiez que le serveur peut se connecter à la base de données

**Indicateurs** :
- Le serveur démarre sans erreur de connexion
- Les logs montrent "✅ Application NestJS créée"
- Pas d'erreur "Connection refused" ou "timeout"

**Si problème de connexion** :
- Vérifiez que PostgreSQL est démarré
- Vérifiez les credentials dans `.env`
- Testez la connexion manuellement : `psql -U postgres -d appmed_db`

---

### 6. Vérifier le Rate Limiting

**Action** : L'endpoint `unified-login` a un rate limit de 5 tentatives par minute

**Si vous avez fait trop de tentatives** :
- Attendez 1 minute
- Ou redémarrez le serveur pour réinitialiser le compteur

**Vérification** : Regardez les logs pour voir si vous recevez une erreur 429 (Too Many Requests)

---

### 7. Tester avec le Script de Diagnostic

**Action** : Exécutez le script de diagnostic avancé

```powershell
.\scripts\diagnostic-connexion-avance.ps1
```

Ce script va :
- ✅ Tester la connexion au serveur
- ✅ Tester la recherche par email
- ✅ Tester la connexion unified-login
- ✅ Afficher les erreurs détaillées

---

## 🐛 Problèmes Courants et Solutions

### ❌ Erreur : "Identifiants invalides"

**Causes possibles** :
1. Email incorrect
2. Mot de passe incorrect
3. Utilisateur inactif (`isActive = false`)
4. Utilisateur supprimé (`isDeleted = true`)
5. Mot de passe non hashé dans la base de données

**Solutions** :
1. Vérifiez l'email exact (case-insensitive mais vérifiez quand même)
2. Vérifiez le mot de passe
3. Vérifiez `isActive` et `isDeleted` dans la base de données
4. Vérifiez que le mot de passe est hashé

---

### ❌ Erreur : "Compte non associé à une structure"

**Cause** : Le staff n'a pas de relation `user` valide

**Solution** :
```sql
-- Vérifier
SELECT s.id, s.email, s."userId", u.id as user_id
FROM staff s
LEFT JOIN "user" u ON s."userId" = u.id
WHERE LOWER(s.email) = LOWER('votre@email.com');

-- Si userId est NULL, corriger
UPDATE staff SET "userId" = (SELECT id FROM "user" WHERE email = 'structure@email.com')
WHERE email = 'votre@email.com';
```

---

### ❌ Erreur : "Compte inactif ou supprimé"

**Cause** : `isActive = false` ou `isDeleted = true`

**Solution** :
```sql
-- Vérifier
SELECT id, email, "isActive", "isDeleted" FROM staff WHERE email = 'votre@email.com';
SELECT id, email, "isActive", "isDeleted" FROM "user" WHERE email = 'votre@email.com';

-- Corriger si nécessaire
UPDATE staff SET "isActive" = true, "isDeleted" = false WHERE email = 'votre@email.com';
UPDATE "user" SET "isActive" = true, "isDeleted" = false WHERE email = 'votre@email.com';
```

---

### ❌ Erreur : "Erreur lors de la connexion"

**Cause** : Erreur générique, vérifiez les logs

**Solutions** :
1. Regardez les logs du serveur pour voir l'erreur exacte
2. Vérifiez la connexion à la base de données
3. Vérifiez que `JWT_SECRET` est défini
4. Vérifiez que tous les services sont injectés correctement

---

### ❌ Erreur 429 : "Too Many Requests"

**Cause** : Rate limiting

**Solution** :
- Attendez 1 minute
- Ou redémarrez le serveur

---

## 🧪 Tests à Effectuer

### Test 1 : Vérifier que le serveur répond
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/health" -Method GET
```

### Test 2 : Tester la recherche par email
```powershell
$body = @{ email = "votre@email.com" } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:3000/api/auth/test-find-email" `
    -Method POST `
    -Body $body `
    -ContentType "application/json"
```

### Test 3 : Tester la connexion
```powershell
$body = @{ 
    email = "votre@email.com"
    password = "votre_mot_de_passe"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" `
    -Method POST `
    -Body $body `
    -ContentType "application/json"
```

---

## 📋 Checklist Complète

- [ ] Serveur démarré et accessible sur le port 3000
- [ ] Logs du serveur consultés (chercher [UNIFIED-LOGIN])
- [ ] Base de données vérifiée (scripts/check-user.sql)
- [ ] Utilisateur existe et est actif
- [ ] Staff a une relation user valide (si staff)
- [ ] Mot de passe correct et hashé
- [ ] Variables d'environnement vérifiées (JWT_SECRET, etc.)
- [ ] Connexion à la base de données fonctionne
- [ ] Rate limiting pas dépassé
- [ ] Script de diagnostic exécuté

---

## 🆘 Si Rien Ne Fonctionne

1. **Redémarrez le serveur** complètement
2. **Vérifiez les logs** du serveur au démarrage
3. **Testez avec un autre utilisateur** pour isoler le problème
4. **Vérifiez la base de données** directement avec psql
5. **Créez un nouvel utilisateur** de test pour vérifier que le système fonctionne

---

## 📞 Informations à Fournir pour Aide

Si le problème persiste, fournissez :
1. Les logs du serveur (lignes avec [UNIFIED-LOGIN])
2. Le résultat de `scripts/check-user.sql`
3. Le message d'erreur exact retourné par l'API
4. Le code de statut HTTP (401, 500, etc.)
5. Les variables d'environnement (sans les valeurs sensibles)

