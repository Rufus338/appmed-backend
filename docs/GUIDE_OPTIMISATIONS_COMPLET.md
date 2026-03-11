# 🚀 Guide Complet d'Optimisation AppMed

## ✅ OPTIMISATIONS DÉJÀ APPLIQUÉES

### 1. Infrastructure & Guards
- ✅ Guard Multi-Tenant renforcé: `src/common/guards/tenant-isolation.guard.ts`
- ✅ Guard Ownership: `src/common/guards/ownership.guard.ts`
- ✅ Migration SQL Index: `src/migrations/1734678000000-AddPerformanceIndexes.ts`

### 2. Service Consultation - MODÈLE COMPLET
- ✅ Pagination cursor-based avec cache Redis
- ✅ QueryBuilder optimisé (évite N+1)
- ✅ Vérification ownership stricte
- ✅ Invalidation cache après modifications
- ✅ `createdByStaffId` obligatoire

### 3. Entités
- ✅ Consultation: `createdByStaffId` obligatoire
- ✅ Ordonnance: `createdByStaffId` obligatoire (à finaliser l'import User)

---

## 📋 PATTERNS À APPLIQUER

### PATTERN 1: Entité avec createdByStaffId

```typescript
@Entity()
export class MonEntity {
  // ... autres champs ...
  
  // ✅ SÉCURITÉ: Isolation multi-tenant
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;
  
  @Column({ name: 'userId', nullable: false })
  userId!: number;
  
  // ✅ SÉCURITÉ: Ownership (créateur)
  @Column({ name: 'createdByStaffId', nullable: false })
  createdByStaffId!: number;
  
  @CreateDateColumn()
  createdAt!: Date;
  
  @UpdateDateColumn()
  updatedAt!: Date;
}
```

### PATTERN 2: Service - findAllPaginated avec Cursor + Cache

```typescript
@Injectable()
export class MonService {
  constructor(
    @InjectRepository(MonEntity) private repo: Repository<MonEntity>,
    private cursorPaginationService: CursorPaginationService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  async findAllPaginated(
    userId: number,
    dto: CursorPaginationDto & { search?: string },
  ) {
    // ✅ Cache key
    const cacheKey = `monentities:${userId}:${dto.cursor || 'first'}:${dto.limit || 50}:${dto.search || ''}`;
    const cached = await this.cacheManager.get(cacheKey);
    if (cached) return cached;

    // ✅ QueryBuilder optimisé
    const queryBuilder = this.repo
      .createQueryBuilder('entity')
      .leftJoinAndSelect('entity.relation1', 'relation1')
      .leftJoinAndSelect('entity.relation2', 'relation2')
      .where('entity.userId = :userId', { userId });

    // ✅ Filtres
    if (dto.search) {
      queryBuilder.andWhere('entity.nom ILIKE :search', { search: `%${dto.search}%` });
    }

    // ✅ Pagination cursor-based
    const result = await this.cursorPaginationService.paginate(
      queryBuilder,
      dto.cursor,
      dto.limit || 50,
      'id',
      'DESC'
    );

    const response = {
      message: 'List paginated',
      data: result.data,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
      limit: result.limit,
    };

    // ✅ Cache (TTL: 60s)
    await this.cacheManager.set(cacheKey, response, 60 * 1000);
    return response;
  }
}
```

### PATTERN 3: Service - findOne avec Cache

```typescript
async findOne(id: number, userId: number) {
  const cacheKey = `entity:${id}:${userId}`;
  const cached = await this.cacheManager.get(cacheKey);
  if (cached) return cached;

  const entity = await this.repo
    .createQueryBuilder('entity')
    .leftJoinAndSelect('entity.relation1', 'relation1')
    .leftJoinAndSelect('entity.relation2', 'relation2')
    .where('entity.id = :id', { id })
    .andWhere('entity.userId = :userId', { userId })
    .getOne();

  if (!entity) {
    throw new NotFoundException('Entity not found or does not belong to your structure');
  }

  const response = { message: 'Entity details', data: entity };
  await this.cacheManager.set(cacheKey, response, 300 * 1000); // 5 min
  return response;
}
```

### PATTERN 4: Service - create avec createdByStaffId

```typescript
async create(dto: CreateDto, staff: Staff) {
  const userId = staff.user.id;
  
  // ✅ Vérifier que les relations appartiennent au tenant
  if (dto.relationId) {
    const relation = await this.relationRepo.findOne({
      where: { id: dto.relationId, userId }
    });
    if (!relation) {
      throw new NotFoundException('Relation not found');
    }
  }

  const entity = this.repo.create({
    ...dto,
    userId,
    createdByStaffId: staff.id, // ✅ Toujours définir le créateur
  });

  const saved = await this.repo.save(entity);
  
  // ✅ Invalider cache de la liste
  await this.cacheManager.del(`entities:${userId}:*`);

  return { message: 'Created successfully', data: saved };
}
```

### PATTERN 5: Service - update avec Vérification Ownership

```typescript
async update(id: number, dto: UpdateDto, staff: Staff) {
  const userId = staff.user.id;
  
  const entity = await this.repo
    .createQueryBuilder('entity')
    .where('entity.id = :id', { id })
    .andWhere('entity.userId = :userId', { userId })
    .getOne();

  if (!entity) {
    throw new NotFoundException('Entity not found');
  }

  // ✅ VÉRIFICATION OWNERSHIP STRICTE
  if (!entity.createdByStaffId) {
    throw new BadRequestException('Entity invalide: créateur non défini');
  }

  if (entity.createdByStaffId !== staff.id && staff.role !== StaffRole.ADMIN_LOCAL) {
    throw new ForbiddenException('Vous ne pouvez modifier que ce que vous avez créé.');
  }

  Object.assign(entity, dto);
  await this.repo.save(entity);

  // ✅ Invalider cache
  await this.cacheManager.del(`entity:${id}:${userId}`);
  await this.cacheManager.del(`entities:${userId}:*`);

  return { message: 'Updated successfully', data: entity };
}
```

### PATTERN 6: Service - remove avec Ownership

```typescript
async remove(id: number, staff: Staff) {
  const userId = staff.user.id;
  
  const entity = await this.repo.findOne({
    where: { id, userId }
  });

  if (!entity) {
    throw new NotFoundException('Entity not found');
  }

  // ✅ Vérification ownership
  if (entity.createdByStaffId !== staff.id && staff.role !== StaffRole.ADMIN_LOCAL) {
    throw new ForbiddenException('Vous ne pouvez supprimer que ce que vous avez créé.');
  }

  await this.repo.remove(entity);
  
  // ✅ Invalider cache
  await this.cacheManager.del(`entity:${id}:${userId}`);
  await this.cacheManager.del(`entities:${userId}:*`);

  return { message: 'Deleted successfully' };
}
```

### PATTERN 7: Controller avec Validation

```typescript
@Controller('entities')
@UseGuards(StaffGuard, TenantIsolationGuard)
export class MonController {
  @Get()
  async findAll(
    @GetStaff() staff: Staff,
    @Query() dto: CursorPaginationDto,
  ) {
    return this.service.findAllPaginated(staff.user.id, dto);
  }

  @Get(':id')
  @UsePipes(new ParseIntPipe())
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff() staff: Staff,
  ) {
    return this.service.findOne(id, staff.user.id);
  }

  @Put(':id')
  @UseGuards(OwnershipGuard) // ✅ Vérification ownership
  @UsePipes(new ParseIntPipe())
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDto,
    @GetStaff() staff: Staff,
  ) {
    return this.service.update(id, dto, staff);
  }
}
```

---

## 🔧 OPTIMISATIONS INFRASTRUCTURE

### Main.ts - Optimisations Réseau

```typescript
// ✅ Compression optimisée (déjà fait)
app.use(compression({ level: 6, threshold: 1024 }));

// ✅ Body parser limité
app.use(express.json({ limit: '5mb' })); // ✅ Réduire de 10mb à 5mb
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// ✅ Helmet strict (déjà fait)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // ... config stricte
    },
  },
}));
```

### Cache Module Configuration

```typescript
// src/app.module.ts
CacheModule.registerAsync({
  isGlobal: true,
  imports: [ConfigModule],
  useFactory: (configService: ConfigService) => {
    const redisHost = configService.get('REDIS_HOST');
    const nodeEnv = configService.get('NODE_ENV');

    // ✅ Redis obligatoire en production
    if (nodeEnv === 'production' && !redisHost) {
      throw new Error('REDIS_HOST required in production');
    }

    if (redisHost) {
      return {
        store: redisStore,
        host: redisHost,
        port: configService.get('REDIS_PORT', 6379),
        password: configService.get('REDIS_PASSWORD'),
        ttl: 60, // ✅ TTL par défaut
        max: 1000,
      };
    }

    // Fallback mémoire en dev uniquement
    return {
      ttl: 60,
      max: 1000,
    };
  },
  inject: [ConfigService],
}),
```

---

## 📝 CHECKLIST PAR MODULE

### Patient Service
- [ ] Ajouter `createdByStaffId` dans entité
- [ ] Optimiser `findAllPaginated` (cursor + cache)
- [ ] Optimiser `findOne` (QueryBuilder + cache)
- [ ] Ajouter vérification ownership dans `update`
- [ ] Ajouter vérification ownership dans `remove`
- [ ] Ajouter invalidation cache

### Ordonnance Service
- [x] `createdByStaffId` obligatoire dans entité ✅
- [ ] Ajouter import User dans entité
- [ ] Optimiser toutes les méthodes avec QueryBuilder
- [ ] Ajouter pagination cursor-based
- [ ] Ajouter cache Redis
- [ ] Ajouter vérification ownership

### Examens Service
- [ ] Ajouter `userId` et `createdByStaffId` dans entité
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter pagination cursor-based
- [ ] Ajouter cache Redis
- [ ] Ajouter vérification ownership

### Acte Chirurgical Service
- [ ] Rendre `createdByStaffId` obligatoire
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter pagination cursor-based
- [ ] Ajouter cache Redis
- [ ] Ajouter vérification ownership

### Hospitalization Service
- [ ] Ajouter `createdByStaffId` dans entité
- [ ] Optimiser toutes les requêtes avec QueryBuilder
- [ ] Ajouter pagination cursor-based
- [ ] Ajouter cache Redis

### Pharmacie Service
- [ ] Ajouter cache sur listes
- [ ] Optimiser requêtes avec QueryBuilder

### Facturation Service
- [ ] Ajouter cache sur listes
- [ ] Optimiser requêtes avec QueryBuilder

### Dashboard Service
- [ ] Ajouter cache sur stats (TTL: 5 min)
- [ ] Optimiser requêtes avec QueryBuilder

---

## 🧪 TESTS À CRÉER

```typescript
describe('Multi-Tenant Isolation', () => {
  it('should not allow access to other tenant data', async () => {
    const staff1 = await createStaff(tenantId: 1);
    const staff2 = await createStaff(tenantId: 2);
    
    const entity = await service.create(dto, staff1);
    
    // Staff2 ne peut pas accéder
    await expect(service.findOne(entity.id, staff2.user.id))
      .rejects.toThrow(NotFoundException);
  });
});

describe('Ownership', () => {
  it('should only allow creator to modify', async () => {
    const creator = await createStaff();
    const other = await createStaff(tenantId: creator.user.id);
    
    const entity = await service.create(dto, creator);
    
    // Autre staff ne peut pas modifier
    await expect(service.update(entity.id, updateDto, other))
      .rejects.toThrow(ForbiddenException);
  });
});
```

---

## ⚡ PERFORMANCE TARGETS

- ✅ Temps de réponse: 20-80ms avec cache
- ✅ Zéro requête N+1
- ✅ Pagination efficace (cursor-based)
- ✅ Isolation multi-tenant parfaite
- ✅ Vérification ownership stricte

---

**Utiliser ce guide comme référence pour optimiser tous les autres modules.**


