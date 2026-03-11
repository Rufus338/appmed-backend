# ✅ Corrections Appliquées - Incohérences req.user

## Résumé

Toutes les corrections recommandées par l'autre IA ont été appliquées pour résoudre les problèmes d'incohérence de `req.user`.

---

## 🔴 Corrections Prioritaires Appliquées

### 1. ✅ StaffGuard - Préserver req.user au lieu de l'écraser

**Fichier** : `src/staff/staff.guard.ts`

**Avant** :
```typescript
request.user = {
  staffId: jwtPayload.sub,
  userId: jwtPayload.userId,
  role: jwtPayload.role,
  // ❌ Pas de sub ni jti
};
```

**Après** :
```typescript
request.user = {
  ...(request.user || {}), // ✅ Préserver les propriétés existantes
  sub: jwtPayload.sub, // ✅ Toujours présent
  staffId: jwtPayload.sub,
  userId: jwtPayload.userId,
  role: jwtPayload.role,
  jti: jwtPayload.jti, // ✅ Préserver le jti
  type: jwtPayload.type || 'staff',
};
```

**Impact** : Les controllers peuvent maintenant toujours accéder à `req.user.sub` et `req.user.jti`.

---

### 2. ✅ Standardisation de req.user partout

**Fichiers corrigés** :

#### a) `src/auth/2fa/2fa.controller.ts`
- **Avant** : `req.user.id` (peut être undefined)
- **Après** : `req.user?.userId ?? req.user?.sub ?? req.user?.id`

#### b) `src/common/interceptors/audit.interceptor.ts`
- **Avant** : `req.user?.userId` (peut être undefined)
- **Après** : `req.user?.userId ?? req.user?.sub ?? req.user?.id`

#### c) `src/waiting-queue/waiting-queue.controller.ts`
- **Avant** : `req.user.id` (peut être undefined)
- **Après** : `req.user?.userId ?? req.user?.sub ?? req.user?.id`
- Ajout de l'import `UnauthorizedException`

**Impact** : Tous les controllers supportent maintenant les différentes formes de `req.user`.

---

### 3. ✅ Harmonisation JwtStrategy - Toujours retourner sub

**Fichier** : `src/auth/strategies/jwt.strategy.ts`

**Avant** :
```typescript
// Pour staff
return { 
  userId: user.id, 
  role: payload.role || user.role, 
  jti: payload.jti,
  staffId: payload.sub,
  type: 'staff'
  // ❌ Pas de sub
};

// Pour user
return { 
  userId: user.id, 
  role: user.role, 
  jti: payload.jti,
  type: 'user'
  // ❌ Pas de sub
};
```

**Après** :
```typescript
// Pour staff
return { 
  sub: user.id, // ✅ Toujours présent
  userId: user.id, 
  role: payload.role || user.role, 
  jti: payload.jti,
  staffId: payload.sub,
  type: 'staff'
};

// Pour user
return { 
  sub: user.id, // ✅ Toujours présent
  userId: user.id, 
  role: user.role, 
  jti: payload.jti,
  type: 'user'
};
```

**Impact** : `req.user.sub` est maintenant toujours disponible après authentification.

---

### 4. ✅ Harmonisation JwtStrategyStaff - Toujours retourner sub

**Fichier** : `src/staff/jwt/jwt.strategy.staff.ts`

**Avant** :
```typescript
return {
  id: payload.sub,
  role: payload.staffRole,
  userId: payload.structureId,
  // ❌ Pas de sub ni jti
};
```

**Après** :
```typescript
return {
  sub: payload.sub, // ✅ Toujours présent
  id: payload.sub,
  role: payload.staffRole,
  userId: payload.structureId || payload.userId,
  jti: payload.jti, // ✅ Préserver le jti
  type: 'staff',
};
```

**Impact** : Cohérence avec `JwtStrategy` et support complet de `sub` et `jti`.

---

## 📊 Résumé des Modifications

| Fichier | Type de Correction | Statut |
|---------|-------------------|--------|
| `src/staff/staff.guard.ts` | Préserver req.user | ✅ |
| `src/auth/2fa/2fa.controller.ts` | Fallback req.user | ✅ |
| `src/common/interceptors/audit.interceptor.ts` | Fallback req.user | ✅ |
| `src/waiting-queue/waiting-queue.controller.ts` | Fallback req.user | ✅ |
| `src/auth/strategies/jwt.strategy.ts` | Ajouter sub | ✅ |
| `src/staff/jwt/jwt.strategy.staff.ts` | Ajouter sub et jti | ✅ |

---

## 🎯 Résultat Attendu

Après ces corrections :

1. ✅ `req.user.sub` est **toujours disponible** après authentification
2. ✅ `req.user.jti` est **toujours disponible** pour la révocation de tokens
3. ✅ Les controllers utilisent un **fallback robuste** pour accéder à l'ID utilisateur
4. ✅ `StaffGuard` **préserve** les propriétés existantes de `req.user` au lieu de les écraser
5. ✅ **Cohérence** entre toutes les stratégies JWT

---

## 🧪 Tests Recommandés

1. **Test de connexion** : Vérifier que `unified-login` fonctionne
2. **Test de logout** : Vérifier que `logout` fonctionne avec `req.user.sub`
3. **Test de refresh** : Vérifier que `refresh` fonctionne
4. **Test de 2FA** : Vérifier que les endpoints 2FA fonctionnent
5. **Test de profile** : Vérifier que `profile` retourne les bonnes données

---

## 📝 Notes

- Le middleware `JwtMiddleware` n'est **pas utilisé** globalement, donc pas de conflit actuel
- Les corrections sont **rétrocompatibles** : le code existant continue de fonctionner
- Les nouvelles propriétés (`sub`, `jti`) sont ajoutées **en plus** des propriétés existantes

---

## ✅ Prochaines Étapes (Optionnelles)

1. **Nettoyage** : Supprimer `JwtMiddleware` s'il n'est pas utilisé
2. **Tests** : Ajouter des tests unitaires pour vérifier les différentes formes de `req.user`
3. **Documentation** : Documenter la structure standard de `req.user` dans la documentation API
