# 🔍 Diagnostic de Connexion - Unified Login

## Problème Identifié

La connexion via `http://localhost:3000/api/auth/unified-login` ne fonctionne pas.

## Analyse des Fichiers

### 1. Endpoint Configuré ✅
- **Fichier**: `src/auth/auth.controller.ts`
- **Route**: `POST /api/auth/unified-login` (ligne 98)
- **Service utilisé**: `EnhancedAuthService.unifiedLogin()`

### 2. Flux d'Authentification

Le service `EnhancedAuthService.unifiedLogin()` suit ce processus :

1. **Normalisation de l'email** (lowercase + trim)
2. **Recherche dans Staff** via `StaffService.findByEmail()`
3. **Si trouvé** → `loginAsStaff()`
4. **Sinon** → Recherche dans User via `UserService.findByEmail()`
5. **Si trouvé** → `loginAsUser()`
6. **Sinon** → Erreur "Identifiants invalides"

## Problèmes Potentiels Identifiés

### ❌ PROBLÈME #1: StaffService.findByEmail() ne filtre pas isActive/isDeleted

**Fichier**: `src/staff/staff.service.ts` (ligne 599-610)

```typescript
async findByEmail(email: string): Promise<Staff | null> {
  const normalizedEmail = email?.toLowerCase().trim();
  if (!normalizedEmail) {
    return null;
  }
  
  return await this.staffRepo.findOne({
    where: { email: normalizedEmail },  // ❌ Manque isActive et isDeleted
    relations: ['user'],
  });
}
```

**Impact**: La méthode peut retourner un staff inactif ou supprimé, ce qui causera une erreur plus tard dans `loginAsStaff()`.

**Solution**: Ajouter les filtres `isActive: true` et `isDeleted: false` dans la requête.

### ❌ PROBLÈME #2: Relation User non chargée

**Fichier**: `src/auth/auth.service.enhanced.ts` (ligne 163-166)

Si le staff n'a pas de relation `user` chargée, la connexion échouera avec :
```
"Compte non associé à une structure"
```

**Vérification**: La méthode `findByEmail()` charge bien la relation `['user']`, mais il faut s'assurer que :
- Le staff a bien un `userId` dans la base de données
- La relation existe dans l'entité Staff

### ❌ PROBLÈME #3: Vérification du mot de passe

**Fichier**: `src/auth/auth.service.enhanced.ts` (ligne 171-178)

Le mot de passe est comparé avec `HashService.compare()`. Si le mot de passe stocké n'est pas hashé correctement, la comparaison échouera.

### ❌ PROBLÈME #4: Configuration JWT

**Fichier**: `src/auth/auth.module.ts` (ligne 26-49)

Si `JWT_SECRET` n'est pas défini ou est invalide, la génération du token échouera.

## Solutions à Appliquer

### ✅ SOLUTION #1: Corriger StaffService.findByEmail()

Ajouter les filtres `isActive` et `isDeleted` pour être cohérent avec `UserService.findByEmail()`.

### ✅ SOLUTION #2: Améliorer les logs

Ajouter plus de logs détaillés pour identifier exactement où la connexion échoue.

### ✅ SOLUTION #3: Vérifier la base de données

Exécuter le script SQL `scripts/check-user.sql` pour vérifier :
- L'utilisateur existe
- `isActive = true`
- `isDeleted = false`
- Le staff a une relation `user` valide
- Le mot de passe est correctement hashé

## Checklist de Diagnostic

- [ ] Vérifier que le serveur est démarré sur le port 3000
- [ ] Vérifier les logs du serveur pour voir les messages `[UNIFIED-LOGIN]`
- [ ] Vérifier que l'utilisateur existe dans la base de données
- [ ] Vérifier que `isActive = true` et `isDeleted = false`
- [ ] Vérifier que le staff a une relation `user` valide
- [ ] Vérifier que le mot de passe est correct
- [ ] Vérifier que `JWT_SECRET` est défini dans `.env`
- [ ] Tester avec l'endpoint de diagnostic `/api/auth/test-find-email`

## Commandes de Test

### 1. Tester la connexion
```powershell
.\scripts\test-login.ps1
```

### 2. Diagnostic complet
```powershell
.\scripts\diagnostic-auth.ps1
```

### 3. Vérifier la base de données
```sql
-- Voir scripts/check-user.sql
```

### 4. Tester la recherche par email
```powershell
# POST http://localhost:3000/api/auth/test-find-email
# Body: { "email": "rufus.mutombo@hopital-central.com" }
```

## Prochaines Étapes

1. Appliquer les corrections dans `StaffService.findByEmail()`
2. Améliorer les logs dans `EnhancedAuthService`
3. Tester avec les scripts de diagnostic
4. Vérifier les données dans la base de données

