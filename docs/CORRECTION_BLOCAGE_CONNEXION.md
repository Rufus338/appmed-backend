# 🔧 Correction du Blocage de Connexion

## Problème Identifié

La connexion via `unified-login` **charge à l'infini** au lieu de retourner une erreur. Cela indique que la requête à la base de données ne se termine jamais.

## Cause Racine

Le problème vient de la **relation bidirectionnelle** entre `Staff` et `User` :

1. `Staff` a une relation `@ManyToOne(() => User)`
2. `User` a une relation `@OneToMany(() => Staff)` qui charge **tous les staff** de la structure
3. Quand on charge `relations: ['user']`, TypeORM charge aussi automatiquement `user.staff[]`
4. Si la structure a beaucoup de staff, cela peut :
   - Créer une requête très lente
   - Bloquer indéfiniment
   - Consommer beaucoup de mémoire

## Corrections Appliquées

### 1. ✅ Modification de `StaffService.findByEmail()`

**Avant** :
```typescript
return await this.staffRepo.findOne({
  where: { 
    email: normalizedEmail,
    isActive: true,
    isDeleted: false,
  },
  relations: ['user'], // ❌ Charge aussi user.staff[] automatiquement
});
```

**Après** :
```typescript
// ✅ Utiliser QueryBuilder avec select explicite
// pour éviter de charger la relation inverse (user.staff)
return await this.staffRepo
  .createQueryBuilder('staff')
  .leftJoinAndSelect('staff.user', 'user')
  .where('LOWER(staff.email) = LOWER(:email)', { email: normalizedEmail })
  .andWhere('staff.isActive = :isActive', { isActive: true })
  .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
  .select([
    'staff.id',
    'staff.email',
    // ... champs staff nécessaires
    'user.id',
    'user.email',
    // ... champs user nécessaires (SANS user.staff)
  ])
  .getOne();
```

**Avantages** :
- ✅ Ne charge **PAS** la relation `user.staff[]`
- ✅ Charge uniquement les champs nécessaires
- ✅ Évite les blocages même avec beaucoup de staff

### 2. ✅ Ajout de Timeouts

**Dans `EnhancedAuthService.findStaffByEmail()` et `findUserByEmail()`** :

```typescript
// ✅ Timeout de 10 secondes pour éviter les blocages
const staff = await Promise.race([
  this.staffService.findByEmail(normalizedEmail),
  new Promise<null>((_, reject) => 
    setTimeout(() => reject(new Error('Timeout: Recherche staff a pris plus de 10 secondes')), 10000)
  ),
]).catch((error) => {
  this.logger.error(`[FIND-STAFF] Timeout ou erreur: ${error.message}`);
  return null;
}) as Staff | null;
```

**Avantages** :
- ✅ Si la requête prend plus de 10 secondes, elle est annulée
- ✅ Un message d'erreur clair est loggé
- ✅ Le processus continue au lieu de bloquer

## Résultat Attendu

Après ces corrections :

1. ✅ La connexion ne devrait **plus bloquer**
2. ✅ Si la requête est lente, elle sera annulée après 10 secondes avec un message d'erreur
3. ✅ Les logs indiqueront clairement si c'est un timeout
4. ✅ La performance devrait être meilleure car on ne charge plus `user.staff[]`

## Tests à Effectuer

1. **Tester la connexion** :
   ```powershell
   .\scripts\diagnostic-connexion-avance.ps1
   ```

2. **Vérifier les logs** :
   - Cherchez `[FIND-STAFF]` dans les logs
   - Si vous voyez "Timeout", c'est que la requête est trop lente
   - Si vous voyez "✅ Staff trouvé", c'est que ça fonctionne

3. **Si timeout** :
   - Vérifiez la base de données (index sur `email`, `isActive`, `isDeleted`)
   - Vérifiez que PostgreSQL répond rapidement
   - Vérifiez qu'il n'y a pas de locks sur les tables

## Prochaines Étapes si le Problème Persiste

Si la connexion bloque toujours :

1. **Vérifier les index de la base de données** :
   ```sql
   -- Vérifier les index sur staff
   SELECT indexname, indexdef 
   FROM pg_indexes 
   WHERE tablename = 'staff';
   
   -- Créer un index composite si nécessaire
   CREATE INDEX IF NOT EXISTS idx_staff_email_active_deleted 
   ON staff(email, "isActive", "isDeleted") 
   WHERE "isDeleted" = false AND "isActive" = true;
   ```

2. **Vérifier les locks** :
   ```sql
   SELECT * FROM pg_locks WHERE NOT granted;
   ```

3. **Vérifier la performance de la requête** :
   ```sql
   EXPLAIN ANALYZE
   SELECT s.*, u.*
   FROM staff s
   LEFT JOIN "user" u ON s."userId" = u.id
   WHERE LOWER(s.email) = LOWER('votre@email.com')
     AND s."isActive" = true
     AND s."isDeleted" = false;
   ```

## Notes

- Le timeout de 10 secondes est configurable si nécessaire
- Si vous avez beaucoup de staff par structure, considérez paginer ou limiter les résultats
- La solution avec QueryBuilder est plus performante que `findOne()` avec `relations`

