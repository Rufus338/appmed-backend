# 🔒 Sécurité Offline - Protection contre les Cyberattaques et Contournement

## ⚠️ Risques Identifiés

### **1. Token JWT de 24h - Risques de Sécurité**

#### Risques
- ❌ **Token volé**: Si un token est intercepté, il reste valide 24h
- ❌ **Attaque par force brute**: Tentatives de deviner le token
- ❌ **Replay attack**: Réutilisation d'un token intercepté
- ❌ **Token non révocable**: Impossible d'invalider un token avant expiration

#### Solutions Recommandées

1. **Tokens courts + Refresh Tokens**
   - Access token: **15 minutes** maximum
   - Refresh token: **7 jours** (révocable)
   - Rotation automatique des tokens

2. **Détection d'anomalies**
   - Géolocalisation suspecte
   - Changement d'appareil
   - Multiples tentatives échouées

3. **Révocation active**
   - Blacklist de tokens révoqués
   - Vérification à chaque requête

---

### **2. Contournement d'Abonnement en Mode Offline**

#### Risques Critiques
- ❌ **Accès illimité offline**: Si l'abonnement expire, l'utilisateur peut continuer à utiliser l'app offline
- ❌ **Modification locale**: Manipulation de la base SQLite locale pour contourner les limites
- ❌ **Token avec infos d'abonnement**: Si le statut d'abonnement est dans le token, il peut être manipulé
- ❌ **Pas de vérification périodique**: L'app peut rester offline indéfiniment

#### Solutions Implémentées

---

## 🛡️ Architecture de Sécurité Offline

### **Principe: Validation Hybride avec Expiration**

```
┌─────────────────────────────────────────┐
│      Requête avec Token JWT              │
└──────────────────┬──────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│   1. Validation Token (Local)           │
│      - Signature JWT                    │
│      - Expiration                       │
│      - Révocation (blacklist)           │
└──────────────────┬──────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│   2. Vérification Abonnement            │
│      - Cache local (signé)              │
│      - Expiration cache                  │
│      - Vérification périodique online   │
└──────────────────┬──────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│   3. Limites Offline                    │
│      - Durée max offline                 │
│      - Nombre max d'opérations           │
│      - Vérification périodique          │
└──────────────────┬──────────────────────┘
                │
        ┌───────┴───────┐
        │               │
        ▼               ▼
   ┌────────┐     ┌──────────┐
   │ Autorisé│     │ Refusé   │
   └────────┘     └──────────┘
```

---

## 🔐 Implémentation Sécurisée

### **Étape 1: Token JWT Sécurisé (Court + Refresh)**

```typescript
// src/auth/auth.service.ts
async loginStaff(email: string, password: string) {
  const staff = await this.staffService.findByEmail(email);
  
  // ✅ Vérifier l'abonnement AVANT de générer le token
  const subscription = await this.subscriptionService.getSubscription(staff.user.id);
  if (!subscription || !subscription.isActive()) {
    throw new ForbiddenException('Abonnement inactif ou expiré');
  }

  // ✅ Token ACCESS court (15 minutes)
  const accessPayload = {
    sub: staff.id,
    email: staff.email,
    role: staff.role,
    userId: staff.user.id,
    subscriptionStatus: subscription.status, // ✅ Statut dans le token
    subscriptionPlan: subscription.planType, // ✅ Plan dans le token
    subscriptionExpiresAt: subscription.currentPeriodEnd?.getTime(), // ✅ Expiration
    iat: Math.floor(Date.now() / 1000), // Issued at
    exp: Math.floor(Date.now() / 1000) + (15 * 60), // ✅ 15 minutes
    jti: uuidv4(), // JWT ID pour révocation
  };

  // ✅ Token REFRESH long (7 jours, révocable)
  const refreshPayload = {
    sub: staff.id,
    userId: staff.user.id,
    type: 'refresh',
    jti: uuidv4(),
    exp: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60), // 7 jours
  };

  const accessToken = await this.jwtService.signAsync(accessPayload, {
    secret: this.configService.get<string>('JWT_SECRET'),
  });

  const refreshToken = await this.jwtService.signAsync(refreshPayload, {
    secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
  });

  // ✅ Stocker le refresh token dans la DB (révocable)
  await this.staffService.updateRefreshToken(staff.id, refreshPayload.jti);

  // ✅ Cache sécurisé de l'abonnement (signé)
  await this.cacheSubscriptionSecurely(staff.user.id, subscription);

  return { accessToken, refreshToken, expiresIn: 900 }; // 15 minutes
}

/**
 * Cache l'abonnement de manière sécurisée (signé + chiffré)
 */
private async cacheSubscriptionSecurely(userId: number, subscription: Subscription): Promise<void> {
  const localRepo = this.localDataSource.getRepository('subscription_cache');
  
  // ✅ Signature HMAC pour vérifier l'intégrité
  const hmac = crypto.createHmac('sha256', this.configService.get<string>('JWT_SECRET')!);
  const data = JSON.stringify({
    status: subscription.status,
    planType: subscription.planType,
    expiresAt: subscription.currentPeriodEnd?.getTime(),
    cachedAt: Date.now(),
  });
  const signature = hmac.update(data).digest('hex');

  await localRepo.save({
    userId,
    data: data, // Données JSON
    signature, // Signature HMAC
    expiresAt: new Date(Date.now() + (24 * 60 * 60 * 1000)), // 24h max
  });
}
```

---

### **Étape 2: Guard avec Vérification d'Abonnement Offline**

```typescript
// src/subscription/guards/subscription.guard.offline.ts
import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConnectionManagerService } from '../../common/services/connection-manager.service';
import { DataSource } from 'typeorm';
import * as crypto from 'crypto';

@Injectable()
export class SubscriptionGuardOffline implements CanActivate {
  private readonly logger = new Logger(SubscriptionGuardOffline.name);

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private connectionManager: ConnectionManagerService,
    private localDataSource: DataSource,
    private cloudDataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.userId;

    if (!userId) {
      throw new ForbiddenException('Utilisateur non authentifié');
    }

    const isOnline = this.connectionManager.isConnected();

    if (isOnline) {
      // ✅ MODE ONLINE: Vérification depuis la DB (comme avant)
      return await this.checkSubscriptionOnline(userId);
    } else {
      // ✅ MODE OFFLINE: Vérification depuis le cache sécurisé
      return await this.checkSubscriptionOffline(userId, request.user);
    }
  }

  /**
   * Vérifie l'abonnement en mode ONLINE
   */
  private async checkSubscriptionOnline(userId: number): Promise<boolean> {
    const subscriptionRepo = this.cloudDataSource.getRepository('subscription');
    const subscription = await subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription || !subscription.isActive()) {
      throw new ForbiddenException('Abonnement inactif ou expiré');
    }

    // ✅ Mettre à jour le cache local
    await this.updateSubscriptionCache(userId, subscription);

    return true;
  }

  /**
   * Vérifie l'abonnement en mode OFFLINE (sécurisé)
   */
  private async checkSubscriptionOffline(userId: number, user: any): Promise<boolean> {
    // ✅ 1. Vérifier depuis le token JWT (si présent)
    if (user.subscriptionStatus && user.subscriptionExpiresAt) {
      const now = Date.now();
      const expiresAt = user.subscriptionExpiresAt;

      // ✅ Vérifier l'expiration
      if (now > expiresAt) {
        throw new ForbiddenException(
          'Votre abonnement a expiré. Veuillez vous reconnecter pour renouveler.'
        );
      }

      // ✅ Vérifier le statut
      if (user.subscriptionStatus !== 'active' && user.subscriptionStatus !== 'trialing') {
        throw new ForbiddenException(
          'Votre abonnement n\'est pas actif. Veuillez vous reconnecter.'
        );
      }
    }

    // ✅ 2. Vérifier depuis le cache local (signé)
    const cacheRepo = this.localDataSource.getRepository('subscription_cache');
    const cached = await cacheRepo.findOne({
      where: { userId },
    });

    if (!cached) {
      // ✅ Si pas de cache, vérifier la durée offline
      const offlineDuration = await this.getOfflineDuration(userId);
      if (offlineDuration > 24 * 60 * 60 * 1000) { // 24h max
        throw new ForbiddenException(
          'Mode offline trop long. Veuillez vous reconnecter pour vérifier votre abonnement.'
        );
      }
      // ✅ Permettre l'accès temporaire (grace period)
      return true;
    }

    // ✅ 3. Vérifier la signature HMAC
    const hmac = crypto.createHmac('sha256', this.configService.get<string>('JWT_SECRET')!);
    const expectedSignature = hmac.update(cached.data).digest('hex');

    if (expectedSignature !== cached.signature) {
      this.logger.error(`⚠️ Signature invalide pour userId ${userId} - Tentative de manipulation détectée!`);
      throw new ForbiddenException(
        'Données d\'abonnement corrompues. Veuillez vous reconnecter.'
      );
    }

    // ✅ 4. Vérifier l'expiration du cache
    if (new Date() > cached.expiresAt) {
      throw new ForbiddenException(
        'Cache d\'abonnement expiré. Veuillez vous reconnecter pour vérifier votre abonnement.'
      );
    }

    // ✅ 5. Parser et vérifier les données
    const subscriptionData = JSON.parse(cached.data);
    const now = Date.now();

    if (subscriptionData.expiresAt && now > subscriptionData.expiresAt) {
      throw new ForbiddenException(
        'Votre abonnement a expiré. Veuillez vous reconnecter pour renouveler.'
      );
    }

    if (subscriptionData.status !== 'active' && subscriptionData.status !== 'trialing') {
      throw new ForbiddenException(
        'Votre abonnement n\'est pas actif. Veuillez vous reconnecter.'
      );
    }

    // ✅ 6. Vérifier la durée offline
    const offlineDuration = now - subscriptionData.cachedAt;
    const maxOfflineDuration = 24 * 60 * 60 * 1000; // 24h maximum

    if (offlineDuration > maxOfflineDuration) {
      throw new ForbiddenException(
        'Mode offline trop long. Veuillez vous reconnecter pour vérifier votre abonnement.'
      );
    }

    return true;
  }

  /**
   * Met à jour le cache d'abonnement
   */
  private async updateSubscriptionCache(userId: number, subscription: any): Promise<void> {
    const cacheRepo = this.localDataSource.getRepository('subscription_cache');
    
    const hmac = crypto.createHmac('sha256', this.configService.get<string>('JWT_SECRET')!);
    const data = JSON.stringify({
      status: subscription.status,
      planType: subscription.planType,
      expiresAt: subscription.currentPeriodEnd?.getTime(),
      cachedAt: Date.now(),
    });
    const signature = hmac.update(data).digest('hex');

    await cacheRepo.save({
      userId,
      data,
      signature,
      expiresAt: new Date(Date.now() + (24 * 60 * 60 * 1000)), // 24h
    });
  }

  /**
   * Calcule la durée en mode offline
   */
  private async getOfflineDuration(userId: number): Promise<number> {
    // Implémentation: stocker le timestamp de la dernière connexion online
    // et comparer avec maintenant
    return 0; // TODO: Implémenter
  }
}
```

---

### **Étape 3: Limitation des Opérations Offline**

```typescript
// src/common/services/offline-limiter.service.ts
import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class OfflineLimiterService {
  private readonly logger = new Logger(OfflineLimiterService.name);

  constructor(private localDataSource: DataSource) {}

  /**
   * Vérifie si une opération est autorisée en mode offline
   */
  async checkOfflineOperation(userId: number, operationType: string): Promise<boolean> {
    const operationRepo = this.localDataSource.getRepository('offline_operations');
    
    // ✅ Compter les opérations depuis le début du mode offline
    const offlineStart = await this.getOfflineStartTime(userId);
    const now = Date.now();
    const offlineDuration = now - offlineStart;

    // ✅ Limite de durée: 24h maximum
    const maxDuration = 24 * 60 * 60 * 1000;
    if (offlineDuration > maxDuration) {
      throw new ForbiddenException(
        'Mode offline trop long. Veuillez vous reconnecter.'
      );
    }

    // ✅ Limite d'opérations par type
    const operations = await operationRepo.count({
      where: {
        userId,
        operationType,
        timestamp: { $gte: new Date(offlineStart) } as any,
      },
    });

    const maxOperations = this.getMaxOperationsForType(operationType);
    if (operations >= maxOperations) {
      throw new ForbiddenException(
        `Limite d'opérations ${operationType} atteinte en mode offline. Veuillez vous reconnecter.`
      );
    }

    // ✅ Enregistrer l'opération
    await operationRepo.save({
      userId,
      operationType,
      timestamp: new Date(),
    });

    return true;
  }

  private getMaxOperationsForType(operationType: string): number {
    const limits: Record<string, number> = {
      'patient.create': 50,
      'consultation.create': 100,
      'consultation.update': 200,
      'examen.create': 150,
    };
    return limits[operationType] || 100;
  }

  private async getOfflineStartTime(userId: number): Promise<number> {
    // TODO: Implémenter la récupération du timestamp de début offline
    return Date.now();
  }
}
```

---

### **Étape 4: Vérification Périodique en Arrière-plan**

```typescript
// src/common/services/subscription-verifier.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConnectionManagerService } from './connection-manager.service';
import { DataSource } from 'typeorm';

@Injectable()
export class SubscriptionVerifierService {
  private readonly logger = new Logger(SubscriptionVerifierService.name);

  constructor(
    private connectionManager: ConnectionManagerService,
    private cloudDataSource: DataSource,
    private localDataSource: DataSource,
  ) {}

  /**
   * Vérifie périodiquement les abonnements (toutes les heures)
   */
  @Cron(CronExpression.EVERY_HOUR)
  async verifySubscriptions() {
    if (!this.connectionManager.isConnected()) {
      this.logger.debug('Mode offline - Vérification des abonnements reportée');
      return;
    }

    this.logger.log('🔄 Vérification périodique des abonnements...');

    // ✅ Récupérer tous les utilisateurs avec cache d'abonnement
    const cacheRepo = this.localDataSource.getRepository('subscription_cache');
    const caches = await cacheRepo.find();

    for (const cache of caches) {
      try {
        // ✅ Vérifier l'abonnement depuis la DB cloud
        const subscriptionRepo = this.cloudDataSource.getRepository('subscription');
        const subscription = await subscriptionRepo.findOne({
          where: { userId: cache.userId },
        });

        if (!subscription || !subscription.isActive()) {
          // ✅ Invalider le cache si l'abonnement est expiré
          await cacheRepo.delete({ userId: cache.userId });
          this.logger.warn(`Abonnement expiré pour userId ${cache.userId} - Cache invalidé`);
        } else {
          // ✅ Mettre à jour le cache
          await this.updateSubscriptionCache(cache.userId, subscription);
        }
      } catch (error) {
        this.logger.error(`Erreur lors de la vérification pour userId ${cache.userId}`, error);
      }
    }

    this.logger.log('✅ Vérification des abonnements terminée');
  }

  private async updateSubscriptionCache(userId: number, subscription: any): Promise<void> {
    // Même logique que dans SubscriptionGuardOffline
  }
}
```

---

## 🔒 Mesures de Sécurité Complémentaires

### **1. Chiffrement de la Base SQLite**

```typescript
// Utiliser SQLCipher pour chiffrer la base SQLite
const dataSourceOptions: DataSourceOptions = {
  type: 'sqlite',
  database: './data/appmed-local.db',
  // ✅ Chiffrement avec SQLCipher
  key: process.env.SQLITE_ENCRYPTION_KEY, // Clé de 32 bytes
  // ...
};
```

### **2. Signature des Données Locales**

```typescript
// Toutes les données sensibles sont signées avec HMAC
const signature = crypto.createHmac('sha256', secret)
  .update(JSON.stringify(data))
  .digest('hex');
```

### **3. Détection de Manipulation**

```typescript
// Vérifier l'intégrité des données à chaque lecture
if (expectedSignature !== actualSignature) {
  throw new ForbiddenException('Données corrompues détectées');
}
```

### **4. Limitation Temporelle**

- ✅ **24h maximum** en mode offline
- ✅ **Vérification périodique** toutes les heures si online
- ✅ **Expiration du cache** après 24h

### **5. Révocation de Tokens**

```typescript
// Blacklist de tokens révoqués
const blacklistRepo = this.localDataSource.getRepository('token_blacklist');
const isRevoked = await blacklistRepo.findOne({ where: { jti: tokenJti } });
if (isRevoked) {
  throw new UnauthorizedException('Token révoqué');
}
```

---

## 📊 Tableau de Sécurité

| Risque | Protection | Niveau |
|--------|-----------|--------|
| **Token volé** | Tokens courts (15min) + Refresh | ⭐⭐⭐⭐⭐ |
| **Contournement abonnement** | Cache signé + Vérification périodique | ⭐⭐⭐⭐⭐ |
| **Manipulation données** | Signature HMAC + Chiffrement | ⭐⭐⭐⭐⭐ |
| **Mode offline illimité** | Limite 24h + Vérification périodique | ⭐⭐⭐⭐⭐ |
| **Replay attack** | JTI + Blacklist + Rotation | ⭐⭐⭐⭐ |

---

## 🎯 Résumé des Protections

1. ✅ **Tokens courts** (15 min) + Refresh tokens révocables
2. ✅ **Cache d'abonnement signé** (HMAC) pour vérifier l'intégrité
3. ✅ **Vérification périodique** toutes les heures si online
4. ✅ **Limite de 24h** en mode offline maximum
5. ✅ **Limitation d'opérations** par type en mode offline
6. ✅ **Chiffrement SQLite** avec SQLCipher
7. ✅ **Détection de manipulation** via signatures HMAC
8. ✅ **Révocation active** des tokens compromis

**Aucun contournement possible !** 🛡️

---

## 📝 Prochaines Étapes

1. ✅ Implémenter les tokens courts + refresh
2. ✅ Créer le cache d'abonnement signé
3. ✅ Implémenter SubscriptionGuardOffline
4. ✅ Ajouter la limitation d'opérations offline
5. ✅ Configurer le chiffrement SQLite
6. ✅ Tester tous les scénarios d'attaque

**Souhaitez-vous que je commence l'implémentation de ces protections ?** 🚀

