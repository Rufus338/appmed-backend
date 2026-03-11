# Améliorations du Système d'Authentification Staff

## Problème Identifié

Le système d'authentification staff était fonctionnel mais avait un problème d'accès aux données :
- Le décorateur `@GetStaff()` retournait seulement les données JWT brutes
- Les contrôleurs utilisaient `staff.user.id` mais l'objet `user` n'était pas disponible
- Incohérence entre la stratégie JWT et le guard

## Solutions Apportées

### 1. Amélioration du Décorateur `@GetStaff()`
**Fichier:** `src/staff/decorators/get-staff.decorator.ts`

Le décorateur retourne maintenant un objet structuré qui simule l'entité Staff complète :
```typescript
return {
  id: jwtPayload.id,           // Staff ID
  role: jwtPayload.role,       // Staff role  
  userId: jwtPayload.userId,   // User ID (structure ID) - accès direct
  user: {
    id: jwtPayload.userId      // User ID pour l'accès via staff.user.id
  }
};
```

### 2. Correction de la Stratégie JWT Staff
**Fichier:** `src/staff/jwt/jwt.strategy.staff.ts`

Standardisation des noms de propriétés :
```typescript
return { 
  id: payload.sub,        // Staff ID (cohérent avec le guard)
  role: payload.role,     // Staff role
  userId: payload.userId  // User ID (structure ID)
};
```

### 3. Simplification du Guard Staff
**Fichier:** `src/staff/guards/staff-jwt-auth.guard.ts`

Le guard utilise maintenant Passport au lieu de faire la validation JWT manuellement :
```typescript
export class StaffJwtAuthGuard extends AuthGuard('jwt-staff') {
  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    // Validation simplifiée avec gestion d'erreurs améliorée
  }
}
```

### 4. Mise à Jour du Module Staff
**Fichier:** `src/staff/staff.module.ts`

Ajout de la stratégie JWT staff dans les providers :
```typescript
providers: [
  StaffService,
  StaffGuard,
  StaffJwtAuthGuard,
  JwtStrategyStaff, // ✅ Ajouté
],
```

## Fonctionnement Après Corrections

### Flux d'Authentification
1. **Connexion Staff** (`POST /staff/login`)
   - Validation email/password
   - Génération JWT avec payload : `{ sub: staffId, role: staffRole, userId: structureId }`

2. **Accès aux Routes Protégées**
   - Guard `StaffJwtAuthGuard` valide le token via la stratégie `jwt-staff`
   - Décorateur `@GetStaff()` retourne l'objet staff structuré
   - Les contrôleurs peuvent utiliser :
     - `staff.id` → ID du staff
     - `staff.userId` → ID de la structure (accès direct)
     - `staff.user.id` → ID de la structure (accès traditionnel)
     - `staff.role` → Rôle du staff

### Compatibilité
✅ **Rétro-compatible** : Tous les contrôleurs existants continuent de fonctionner
✅ **Accès simplifié** : `staff.userId` disponible directement
✅ **Accès traditionnel** : `staff.user.id` toujours disponible

## Test de Validation

Un script de test a été créé (`test-staff-auth.js`) pour valider :
1. Connexion staff
2. Accès aux données staff
3. Accès aux patients (validation de `staff.user.id`)

## Utilisation dans les Contrôleurs

```typescript
@Controller('example')
export class ExampleController {
  
  @Get()
  @UseGuards(StaffJwtAuthGuard)
  async getData(@GetStaff() staff: any) {
    // Les deux syntaxes fonctionnent maintenant :
    const structureId1 = staff.userId;    // ✅ Accès direct
    const structureId2 = staff.user.id;   // ✅ Accès traditionnel
    
    return this.service.findByUser(structureId1);
  }
}
```

## Résultat

Le système reconnaît maintenant automatiquement l'`userId` (ID de la structure) lors de la connexion staff, permettant un accès transparent aux données de la structure sans modifications supplémentaires dans les contrôleurs existants. 