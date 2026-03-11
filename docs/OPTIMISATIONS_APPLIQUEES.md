# 🚀 Plan d'Optimisation AppMed - Statut

## ✅ OPTIMISATIONS APPLIQUÉES

### 1. Guards Multi-Tenant & Ownership
- ✅ `src/common/guards/tenant-isolation.guard.ts` - Guard renforcé pour isolation tenant
- ✅ `src/common/guards/ownership.guard.ts` - Guard pour vérification ownership

### 2. Migration SQL - Index Performance
- ✅ `src/migrations/1734678000000-AddPerformanceIndexes.ts` - Tous les index PostgreSQL créés

### 3. Entités - createdByStaffId Obligatoire
- ✅ `src/consultation/consultation.entity.ts` - `createdByStaffId` rendu obligatoire (nullable: false)

### 4. Service Consultation - Optimisé
- ✅ Pagination cursor-based (remplace skip/take)
- ✅ Cache Redis (TTL: 60s pour listes, 300s pour détails)
- ✅ QueryBuilder optimisé avec leftJoinAndSelect (évite N+1)
- ✅ Vérification ownership stricte (createdByStaffId)
- ✅ Invalidation cache après modifications

---

## 🔄 OPTIMISATIONS EN COURS

### Service Consultation
- ✅ findAllPaginated - Optimisé avec cursor + cache
- ✅ findOne - Optimisé avec QueryBuilder + cache
- ✅ update - Vérification ownership améliorée
- ⏳ getExamensByConsultationId - À optimiser avec QueryBuilder
- ⏳ getOrdonnancesByConsultationId - À optimiser avec QueryBuilder

---

## 📋 MODULES À OPTIMISER (Priorité)

### 🔴 PRIORITÉ CRITIQUE

#### 1. Patient Service
- [ ] Ajouter `createdByStaffId` obligatoire dans entité
- [ ] Optimiser `findAllPaginated` avec cursor-based + cache
- [ ] Optimiser `findOne` avec QueryBuilder + cache
- [ ] Ajouter vérification ownership dans `update` et `remove`
- [ ] Invalider cache après modifications

#### 2. Ordonnance Service
- [ ] Ajouter `createdByStaffId` obligatoire dans entité
- [ ] Optimiser pagination avec cursor-based + cache
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter vérification ownership

#### 3. Examens Service
- [ ] Ajouter `createdByStaffId` obligatoire dans entité
- [ ] Optimiser pagination avec cursor-based + cache
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter vérification ownership

#### 4. Acte Chirurgical Service
- [ ] Ajouter `createdByStaffId` obligatoire dans entité
- [ ] Optimiser pagination avec cursor-based + cache
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter vérification ownership

#### 5. Hospitalization Service
- [ ] Ajouter `createdByStaffId` obligatoire dans entité
- [ ] Optimiser pagination avec cursor-based + cache
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter vérification ownership

### 🟡 PRIORITÉ ÉLEVÉE

#### 6. Pharmacie Service
- [ ] Optimiser listes avec cache
- [ ] Optimiser requêtes avec QueryBuilder

#### 7. Facturation Service
- [ ] Optimiser listes avec cache
- [ ] Optimiser requêtes avec QueryBuilder

#### 8. Dashboard Service
- [ ] Optimiser stats avec cache (TTL: 5 min)
- [ ] Optimiser requêtes avec QueryBuilder

---

## 🛠️ OPTIMISATIONS INFRASTRUCTURE

### Main.ts - Compression & Security
- [x] Compression déjà configurée (level 6) ✅
- [ ] Réduire body parser limit à 5mb (actuellement 10mb)
- [ ] Optimiser Helmet config

### Cache Redis
- [ ] Vérifier que CacheModule est bien configuré avec Redis en prod
- [ ] Ajouter fallback mémoire en dev uniquement

### Logs & Monitoring
- [ ] Activer logs des requêtes lentes (>300ms)
- [ ] Optimiser logs (pas de stacktrace en production)
- [ ] Ajouter détecteur d'anomalies (flood, bruteforce)

---

## 📝 PATTERN À APPLIQUER POUR CHAQUE SERVICE

### 1. Entité
```typescript
@Column({ name: 'createdByStaffId', nullable: false })
createdByStaffId!: number;
```

### 2. Service - findAllPaginated
```typescript
async findAllPaginated(userId: number, dto: CursorPaginationDto) {
  const cacheKey = `entity:${userId}:${dto.cursor || 'first'}:${dto.limit}`;
  const cached = await this.cacheManager.get(cacheKey);
  if (cached) return cached;

  const queryBuilder = this.repo
    .createQueryBuilder('entity')
    .leftJoinAndSelect('entity.relation', 'relation')
    .where('entity.userId = :userId', { userId });

  const result = await this.cursorPaginationService.paginate(
    queryBuilder,
    dto.cursor,
    dto.limit || 50,
    'id',
    'DESC'
  );

  const response = { data: result.data, nextCursor: result.nextCursor, hasMore: result.hasMore };
  await this.cacheManager.set(cacheKey, response, 60 * 1000);
  return response;
}
```

### 3. Service - findOne
```typescript
async findOne(id: number, userId: number) {
  const cacheKey = `entity:${id}:${userId}`;
  const cached = await this.cacheManager.get(cacheKey);
  if (cached) return cached;

  const entity = await this.repo
    .createQueryBuilder('entity')
    .leftJoinAndSelect('entity.relation', 'relation')
    .where('entity.id = :id', { id })
    .andWhere('entity.userId = :userId', { userId })
    .getOne();

  if (!entity) throw new NotFoundException();
  
  const response = { data: entity };
  await this.cacheManager.set(cacheKey, response, 300 * 1000);
  return response;
}
```

### 4. Service - update
```typescript
async update(id: number, dto: UpdateDto, staff: Staff) {
  const userId = staff.user.id;
  const entity = await this.repo
    .createQueryBuilder('entity')
    .where('entity.id = :id', { id })
    .andWhere('entity.userId = :userId', { userId })
    .getOne();

  if (!entity) throw new NotFoundException();

  // ✅ Vérification ownership
  if (entity.createdByStaffId !== staff.id && staff.role !== StaffRole.ADMIN_LOCAL) {
    throw new ForbiddenException('Vous ne pouvez modifier que ce que vous avez créé.');
  }

  Object.assign(entity, dto);
  await this.repo.save(entity);

  // ✅ Invalider cache
  await this.cacheManager.del(`entity:${id}:${userId}`);
  await this.cacheManager.del(`entities:${userId}:*`);

  return { data: entity };
}
```

---

## 🧪 TESTS À CRÉER

### 1. Tests Multi-Tenant
- [ ] Staff ne peut pas accéder aux données d'un autre userId
- [ ] Isolation parfaite entre tenants

### 2. Tests Ownership
- [ ] Staff ne peut modifier que ce qu'il a créé
- [ ] Admin local peut tout modifier

### 3. Tests Performance
- [ ] Pagination cursor fonctionne
- [ ] Cache fonctionne (hit/miss)
- [ ] Aucune requête N+1 détectée
- [ ] Index réduisent les temps de réponse

---

## ⏱️ TEMPS ESTIMÉ

- ✅ Guards & Migration: TERMINÉ
- ✅ Consultation Service: TERMINÉ
- ⏳ Autres services (Patient, Ordonnance, Examens, etc.): ~4-6 heures
- ⏳ Tests: ~2-3 heures
- ⏳ Documentation: ~1 heure

**TOTAL RESTANT: ~7-10 heures**

---

**Dernière mise à jour**: 2024-12-19


