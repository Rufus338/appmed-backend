# Invalidation du Cache Redis lors des Mises à Jour

## ⚠️ Réponse Importante

**Non, Redis ne se met PAS à jour automatiquement** quand vous modifiez des données dans Neon (PostgreSQL).

**Mais** : Votre application a déjà des mécanismes pour invalider le cache automatiquement !

## 🔄 Comment Ça Fonctionne Actuellement

### 1. Cache avec TTL (Time To Live)

Les données en cache expirent automatiquement après un certain temps :

```typescript
// Exemple : Cache des statistiques du dashboard
await redisCache.getCachedStats('dashboard:stats', queryFn, 300);
// ⏱️ Expire après 5 minutes (300 secondes)
```

**Avantage** : Les données obsolètes sont automatiquement supprimées
**Inconvénient** : Peut prendre jusqu'à 5 minutes pour voir les nouvelles données

### 2. Invalidation Manuelle (Recommandé)

Quand vous modifiez des données, vous devez invalider le cache manuellement :

```typescript
// Exemple : Mise à jour d'un patient
async updatePatient(id: number, data: UpdatePatientDto) {
  // 1. Mettre à jour dans PostgreSQL (Neon)
  const patient = await this.patientRepo.update(id, data);
  
  // 2. Invalider le cache de ce patient
  await this.redisCache.invalidateEntityCache('patient', id);
  // ✅ Toutes les données en cache de ce patient sont supprimées
  
  // 3. La prochaine requête récupérera les nouvelles données depuis Neon
  return patient;
}
```

## 🎯 Stratégies d'Invalidation

### Stratégie 1 : Invalidation par Entité (Recommandée)

```typescript
// Dans votre service
import { RedisCacheService } from '../cache/redis-cache.service';

async updatePatient(id: number, data: UpdatePatientDto) {
  // Mise à jour dans Neon
  await this.patientRepo.update(id, data);
  
  // Invalidation du cache
  await this.redisCache.invalidateEntityCache('patient', id);
  // Supprime : patient:123:*, patient:123:profile, etc.
}
```

### Stratégie 2 : Invalidation par Pattern

```typescript
// Invalider tous les caches d'une entité
await this.redisCache.delPattern('patient:*');
// Supprime tous les caches commençant par "patient:"

// Invalider un pattern spécifique
await this.redisCache.delPattern('dashboard:stats:*');
```

### Stratégie 3 : Invalidation Globale (À éviter)

```typescript
// ⚠️ Ne faites PAS ça en production !
await this.redisCache.delPattern('*'); // Supprime TOUT le cache
```

## 📝 Exemple Complet : Service Patient

Voici comment améliorer votre service pour invalider automatiquement le cache :

```typescript
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Patient } from './patient.entity';
import { RedisCacheService } from '../cache/redis-cache.service';

@Injectable()
export class PatientService {
  constructor(
    @InjectRepository(Patient) private patientRepo: Repository<Patient>,
    private readonly redisCache: RedisCacheService,
  ) {}

  async create(data: CreatePatientDto) {
    // 1. Créer dans Neon
    const patient = await this.patientRepo.save(data);
    
    // 2. Invalider les listes de patients (car nouveau patient ajouté)
    await this.redisCache.delPattern('list:patient:*');
    
    return patient;
  }

  async update(id: number, data: UpdatePatientDto) {
    // 1. Mettre à jour dans Neon
    const patient = await this.patientRepo.update(id, data);
    
    // 2. Invalider le cache de ce patient spécifique
    await this.redisCache.invalidateEntityCache('patient', id);
    
    // 3. Invalider les listes qui pourraient contenir ce patient
    await this.redisCache.delPattern('list:patient:*');
    
    return patient;
  }

  async delete(id: number) {
    // 1. Supprimer dans Neon
    await this.patientRepo.delete(id);
    
    // 2. Invalider tous les caches liés
    await this.redisCache.invalidateEntityCache('patient', id);
    await this.redisCache.delPattern('list:patient:*');
  }

  async findOne(id: number) {
    // Utiliser le cache pour la lecture
    return this.redisCache.getCachedPatientData(
      id,
      'profile',
      () => this.patientRepo.findOne({ where: { id } }),
      300 // Cache 5 minutes
    );
  }
}
```

## 🔧 Amélioration Automatique avec TypeORM Hooks

Vous pouvez utiliser les hooks TypeORM pour invalider automatiquement :

```typescript
import { EntitySubscriberInterface, EventSubscriber, UpdateEvent } from 'typeorm';
import { Patient } from './patient.entity';
import { RedisCacheService } from '../cache/redis-cache.service';

@EventSubscriber()
export class PatientSubscriber implements EntitySubscriberInterface<Patient> {
  constructor(private readonly redisCache: RedisCacheService) {}

  async afterUpdate(event: UpdateEvent<Patient>) {
    if (event.entity?.id) {
      // Invalider automatiquement le cache après mise à jour
      await this.redisCache.invalidateEntityCache('patient', event.entity.id);
    }
  }

  async afterRemove(event: RemoveEvent<Patient>) {
    if (event.entity?.id) {
      await this.redisCache.invalidateEntityCache('patient', event.entity.id);
    }
  }
}
```

## ⚡ Meilleure Pratique : Write-Through Cache

Pour garantir la cohérence immédiate :

```typescript
async updatePatient(id: number, data: UpdatePatientDto) {
  // 1. Mettre à jour dans Neon
  const patient = await this.patientRepo.update(id, data);
  
  // 2. Mettre à jour directement dans Redis (write-through)
  await this.redisCache.set(`patient:${id}:profile`, patient, { ttl: 300 });
  
  // 3. Invalider les listes
  await this.redisCache.delPattern('list:patient:*');
  
  return patient;
}
```

## 📊 Tableau Comparatif

| Stratégie | Cohérence | Performance | Complexité |
|-----------|-----------|-------------|-----------|
| **TTL seul** | ⚠️ Délai jusqu'à TTL | ✅ Bonne | ✅ Simple |
| **Invalidation manuelle** | ✅ Immédiate | ✅ Excellente | ⚠️ Moyenne |
| **Hooks TypeORM** | ✅ Immédiate | ✅ Excellente | ⚠️ Moyenne |
| **Write-through** | ✅ Immédiate | ✅ Excellente | ❌ Complexe |

## 🎯 Recommandation pour Votre Application

### Pour les Données Critiques (Patients, Consultations)

```typescript
// Toujours invalider après modification
async updatePatient(id: number, data: UpdatePatientDto) {
  const patient = await this.patientRepo.update(id, data);
  await this.redisCache.invalidateEntityCache('patient', id);
  return patient;
}
```

### Pour les Données Moins Critiques (Statistiques)

```typescript
// TTL suffit (expire automatiquement)
await this.redisCache.getCachedStats('dashboard:stats', queryFn, 300);
// Les stats se mettront à jour toutes les 5 minutes
```

## 🔍 Vérifier si le Cache est À Jour

Vous pouvez vérifier dans Redis :

```bash
# Voir toutes les clés en cache
redis-cli KEYS "patient:*"

# Voir une valeur spécifique
redis-cli GET "patient:123:profile"

# Supprimer manuellement si nécessaire
redis-cli DEL "patient:123:profile"
```

## ⚠️ Points Importants

1. **Redis ne se met PAS à jour automatiquement**
   - Vous devez invalider le cache après chaque modification
   - Ou utiliser un TTL court pour expiration automatique

2. **Les données dans Neon sont toujours à jour**
   - Neon est la source de vérité
   - Redis est juste un cache pour performance

3. **Invalidation = Suppression du cache**
   - La prochaine requête récupérera les nouvelles données depuis Neon
   - Le cache sera reconstruit avec les nouvelles données

## 🚀 Prochaines Étapes

Pour garantir que vos mises à jour sont immédiatement visibles :

1. ✅ Ajoutez l'invalidation du cache dans tous vos services `update/create/delete`
2. ✅ Utilisez `invalidateEntityCache()` après chaque modification
3. ✅ Testez que les nouvelles données apparaissent immédiatement

Voulez-vous que je vous aide à ajouter l'invalidation automatique dans vos services ?

sk-28d4eaad35b249a2b97828a7c91357c1