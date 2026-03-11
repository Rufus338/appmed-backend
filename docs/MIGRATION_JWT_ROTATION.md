# 🔄 Guide de Migration : JwtRotationService → JwtRotationEnhancedService

## ✅ Corrections Appliquées

### 1. Erreur TypeScript dans `app.module.ts`
- **Problème** : Propriété `limit` dupliquée dans la configuration Throttler (lignes 212-213)
- **Correction** : Fusion des deux propriétés en une seule avec logique adaptative
  ```typescript
  // Avant (ERREUR)
  {
    name: 'strict',
    limit: 3,
    limit: isDev ? 100 : 10, // ❌ Duplication
  }
  
  // Après (CORRIGÉ)
  {
    name: 'strict',
    limit: isDev ? 100 : 3, // ✅ Une seule propriété
  }
  ```

### 2. Intégration du Service Amélioré
- **Fichier** : `src/security/security.module.ts`
- **Ajout** : `JwtRotationEnhancedService` dans les providers et exports
- **Ancien service** : Conservé pour compatibilité (à déprécier progressivement)

## 📋 Migration Progressive

### Étape 1 : Service Disponible (✅ FAIT)
Le `JwtRotationEnhancedService` est maintenant disponible dans `SecurityModule` et peut être injecté partout.

### Étape 2 : Mise à jour de `auth.module.ts` (Optionnel)

Si vous souhaitez utiliser le service amélioré dans le module d'authentification :

```typescript
// Dans auth.module.ts
import { JwtRotationEnhancedService } from '../security/jwt-rotation-enhanced.service';

@Module({
  imports: [
    SecurityModule, // Contient déjà JwtRotationEnhancedService
    // ...
  ],
  providers: [
    // ...
    // Remplacer JwtRotationService par JwtRotationEnhancedService si nécessaire
  ],
})
```

### Étape 3 : Utilisation dans les Services

#### Ancien Service (Toujours fonctionnel)
```typescript
constructor(
  private jwtRotationService: JwtRotationService,
) {}

async verifyToken(token: string) {
  return await this.jwtRotationService.verifyWithRotation(
    token,
    async (t, secret) => this.jwtService.verify(t, { secret })
  );
}
```

#### Nouveau Service (Recommandé)
```typescript
constructor(
  private jwtRotationService: JwtRotationEnhancedService,
) {}

async verifyToken(token: string) {
  // Même API, mais avec fonctionnalités améliorées
  return await this.jwtRotationService.verifyWithRotation(
    token,
    async (t, secret) => this.jwtService.verify(t, { secret })
  );
}
```

### Étape 4 : Configuration (Optionnel)

Ajouter dans `.env` pour personnaliser :

```env
# Intervalle de rotation (défaut: 30 jours)
JWT_ROTATION_INTERVAL_DAYS=30

# Période de grâce (défaut: 7 jours)
JWT_GRACE_PERIOD_DAYS=7

# Activer/désactiver la rotation automatique
JWT_AUTO_ROTATION=true
```

## 🎯 Avantages du Service Amélioré

1. ✅ **Rotation basée sur la date réelle** (30 jours exacts, pas le 1er du mois)
2. ✅ **Période de grâce** (7 jours pour les anciens tokens)
3. ✅ **Support de plusieurs secrets actifs** simultanément
4. ✅ **Rotation d'urgence** (`emergencyRotate()`)
5. ✅ **Audit complet** de toutes les rotations
6. ✅ **Statistiques** (`getRotationStats()`)
7. ✅ **Nettoyage automatique** des secrets expirés

## 🔍 Vérification

Pour vérifier que tout fonctionne :

```typescript
// Dans un contrôleur ou service
constructor(
  private jwtRotationService: JwtRotationEnhancedService,
) {}

@Get('jwt/stats')
async getStats() {
  return this.jwtRotationService.getRotationStats();
}
```

## ⚠️ Notes Importantes

1. **Les deux services coexistent** : L'ancien continue de fonctionner, le nouveau est disponible
2. **Pas de breaking changes** : L'API est compatible
3. **Migration progressive** : Vous pouvez migrer module par module
4. **Tests recommandés** : Tester en développement avant production

## 📚 Documentation Complète

Voir `docs/JWT_ROTATION_RECOMMENDATIONS.md` pour les détails complets et les meilleures pratiques.

