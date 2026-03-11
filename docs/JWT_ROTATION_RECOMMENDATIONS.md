# 🔐 Recommandations pour la Rotation des Secrets JWT

## 📋 Vue d'ensemble

Ce document présente les meilleures pratiques pour la rotation des secrets JWT dans une application de production sécurisée.

## 🎯 Objectifs de Sécurité

1. **Limiter l'impact d'une compromission** : Si un secret est compromis, il doit être rapidement remplacé
2. **Rotation périodique** : Changer les secrets régulièrement même sans compromission
3. **Transition en douceur** : Éviter d'invalider tous les tokens actifs lors d'une rotation
4. **Traçabilité** : Logger toutes les rotations pour audit

## ✅ Améliorations Recommandées

### 1. **Rotation Basée sur la Date Réelle (30 jours exacts)**

**Problème actuel** : La rotation se fait le 1er de chaque mois, pas exactement tous les 30 jours.

**Solution** : Vérifier quotidiennement si 30 jours se sont écoulés depuis la dernière rotation.

```typescript
// Vérification quotidienne à minuit
@Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
async checkAndRotateIfNeeded() {
  const daysSinceRotation = this.calculateDaysSinceLastRotation();
  if (daysSinceRotation >= 30) {
    await this.rotateSecrets('SCHEDULED');
  }
}
```

### 2. **Période de Grâce (Grace Period)**

**Pourquoi** : Permettre aux tokens existants de continuer à fonctionner pendant une période après la rotation.

**Recommandation** : 7 jours de période de grâce
- Les nouveaux tokens utilisent le nouveau secret
- Les anciens tokens continuent de fonctionner pendant 7 jours
- Après 7 jours, les anciens secrets sont supprimés

### 3. **Support de Plusieurs Secrets Actifs**

**Avantage** : Permet une transition en douceur sans invalider les sessions actives.

```typescript
// Vérifier avec tous les secrets valides
async verifyWithRotation(token: string, verifyFn: Function) {
  const validSecrets = this.getAllValidSecrets(); // Actif + précédents non expirés
  for (const secret of validSecrets) {
    try {
      return await verifyFn(token, secret);
    } catch (error) {
      continue; // Essayer le suivant
    }
  }
  throw new Error('Token invalide');
}
```

### 4. **Rotation d'Urgence**

**Scénarios** :
- Compromission suspectée ou confirmée
- Fuite de données
- Attaque détectée

**Implémentation** :
```typescript
async emergencyRotate() {
  await this.rotateSecrets('EMERGENCY');
  // Notifier immédiatement les administrateurs
  await this.notifyAdmins('ROTATION_D_URGENCE');
}
```

### 5. **Audit et Traçabilité**

**Recommandation** : Logger toutes les rotations avec :
- Date et heure
- Raison (SCHEDULED, MANUAL, EMERGENCY, COMPROMISED)
- Identifiant du secret
- Métadonnées (durée depuis dernière rotation, etc.)

### 6. **Persistance des Secrets**

**Options** :

#### Option A : Base de données (Simple)
- Stocker les secrets dans une table dédiée
- Chiffrer les secrets au repos
- Avantage : Simple à implémenter
- Inconvénient : Si la DB est compromise, les secrets le sont aussi

#### Option B : Gestionnaire de Secrets Externe (Recommandé pour Production)
- **AWS Secrets Manager**
- **HashiCorp Vault**
- **Azure Key Vault**
- **Google Secret Manager**

**Avantages** :
- Chiffrement automatique
- Rotation automatique possible
- Accès contrôlé
- Audit intégré

### 7. **Configuration Flexible**

**Variables d'environnement recommandées** :

```env
# Intervalle de rotation (en jours)
JWT_ROTATION_INTERVAL_DAYS=30

# Période de grâce (en jours)
JWT_GRACE_PERIOD_DAYS=7

# Fréquence de vérification (en heures)
JWT_CHECK_INTERVAL_HOURS=24

# Activer/désactiver la rotation automatique
JWT_AUTO_ROTATION=true

# Longueur minimale du secret (en bytes)
JWT_MIN_SECRET_LENGTH=64
```

### 8. **Notifications et Alertes**

**Recommandation** : Notifier les administrateurs lors de :
- Rotation automatique (email/Slack)
- Rotation d'urgence (notification immédiate)
- Échec de rotation (alerte critique)

### 9. **Tests et Validation**

**Tests recommandés** :
- Test de rotation automatique
- Test de période de grâce
- Test de rotation d'urgence
- Test de vérification avec plusieurs secrets
- Test de nettoyage des secrets expirés

## 🚀 Implémentation

### Étape 1 : Utiliser le Service Amélioré

Le service `JwtRotationEnhancedService` inclut toutes ces améliorations :

```typescript
// Dans security.module.ts
import { JwtRotationEnhancedService } from './jwt-rotation-enhanced.service';

@Module({
  providers: [
    JwtRotationEnhancedService, // Au lieu de JwtRotationService
    // ...
  ],
  exports: [JwtRotationEnhancedService],
})
```

### Étape 2 : Intégrer dans le Service d'Authentification

```typescript
// Dans votre service d'authentification
constructor(
  private jwtRotationService: JwtRotationEnhancedService,
) {}

async verifyToken(token: string) {
  return await this.jwtRotationService.verifyWithRotation(
    token,
    async (t, secret) => {
      return this.jwtService.verify(t, { secret });
    }
  );
}
```

### Étape 3 : Ajouter un Endpoint pour Rotation Manuelle

```typescript
// Dans votre contrôleur admin
@Post('jwt/rotate')
@UseGuards(AdminGuard)
async rotateJwtSecret(@Body() dto: { reason?: string }) {
  if (dto.reason === 'EMERGENCY') {
    await this.jwtRotationService.emergencyRotate();
  } else {
    await this.jwtRotationService.manualRotate();
  }
  return { message: 'Secret rotated successfully' };
}
```

### Étape 4 : Monitoring et Statistiques

```typescript
@Get('jwt/stats')
@UseGuards(AdminGuard)
async getRotationStats() {
  return this.jwtRotationService.getRotationStats();
}
```

## 📊 Métriques Recommandées

Surveiller :
- Nombre de rotations par mois
- Durée moyenne entre rotations
- Nombre de tokens vérifiés avec anciens secrets
- Taux d'échec de vérification
- Alertes de rotation d'urgence

## ⚠️ Points d'Attention

1. **Ne jamais exposer les secrets** dans les logs ou réponses API
2. **Chiffrer les secrets au repos** si stockés en base de données
3. **Limiter l'accès** à la rotation manuelle (admin uniquement)
4. **Tester en staging** avant production
5. **Documenter les procédures** de rotation d'urgence

## 🔄 Migration depuis l'Ancien Service

1. Remplacer `JwtRotationService` par `JwtRotationEnhancedService`
2. Mettre à jour les appels à `verifyWithRotation`
3. Configurer les variables d'environnement
4. Tester en environnement de développement
5. Déployer en production avec monitoring

## 📚 Ressources

- [OWASP JWT Best Practices](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html)
- [NIST Guidelines on Secret Management](https://csrc.nist.gov/publications/detail/sp/800-57-part-1/rev-5/final)
- [AWS Secrets Manager Best Practices](https://docs.aws.amazon.com/secretsmanager/latest/userguide/best-practices.html)

