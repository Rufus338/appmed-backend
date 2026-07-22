import { Injectable, NotFoundException, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Medicament } from '../medicament.entity';
import { CreateMedicamentDto } from '../dto/create-medicament.dto';
import { CursorPaginationService } from '../../common/pagination/cursor-pagination.service';
import { CacheKeys } from '../../common/cache/cache-keys';

@Injectable()
export class MedicationService {
  private readonly logger = new Logger(MedicationService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Medicament) private readonly medicamentRepo: Repository<Medicament>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
  ) {}

  async create(dto: CreateMedicamentDto, userId: number): Promise<Medicament> {
    const medicament = this.medicamentRepo.create({ ...dto, userId });
    const saved = await this.medicamentRepo.save(medicament);
    await this.bumpUserCacheVersion(userId);
    return saved;
  }

  async findAll(userId: number, page: number = 1, limit: number = 10, search?: string, cursor?: string) {
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.medicament(userId)}:v${cacheVersion}:${page}:${limit}:${search || ''}:${cursor || 'first'}`;

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) return cached;

    const qb = this.medicamentRepo.createQueryBuilder('m')
      .where('m.userId = :userId', { userId })
      .andWhere('m.isActive = :isActive', { isActive: true });

    if (search) qb.andWhere('(m.nom ILIKE :s OR m.dci ILIKE :s)', { s: `%${search}%` });

    const result = cursor
      ? await this.cursorPaginationService.paginate(qb, cursor, limit, 'id', 'DESC')
      : await (async () => {
          const [items, total] = await qb.skip((page - 1) * limit).take(limit).orderBy('m.id', 'DESC').getManyAndCount();
          return { data: items, total, page, limit, totalPages: Math.ceil(total / limit) };
        })();

    await this.cacheManager.set(cacheKey, result, this.cacheKeys.TTL.LIST * 1000);
    return result;
  }

  async findOne(id: number, userId: number): Promise<Medicament> {
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.medicament(userId, id)}:v${cacheVersion}`;
    const cached = await this.cacheManager.get<Medicament>(cacheKey);
    if (cached) return cached;

    const m = await this.medicamentRepo.createQueryBuilder('m')
      .where('m.id = :id', { id }).andWhere('m.userId = :userId', { userId }).getOne();
    if (!m) throw new NotFoundException(`Médicament #${id} non trouvé`);

    await this.cacheManager.set(cacheKey, m, this.cacheKeys.TTL.DETAIL * 1000);
    return m;
  }

  async update(id: number, dto: Partial<CreateMedicamentDto>, userId: number): Promise<Medicament> {
    const m = await this.findOne(id, userId);
    Object.assign(m, dto);
    const saved = await this.medicamentRepo.save(m);
    await this.bumpUserCacheVersion(userId);
    return saved;
  }

  async remove(id: number, userId: number): Promise<void> {
    const m = await this.findOne(id, userId);
    m.isActive = false;
    await this.medicamentRepo.save(m);
    await this.bumpUserCacheVersion(userId);
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const key = `cache_version:medicament:${userId}`;
    let v = await this.cacheManager.get<number>(key);
    if (v === undefined || v === null) { v = 1; await this.cacheManager.set(key, v, 0); }
    return v;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const key = `cache_version:medicament:${userId}`;
    const v = (await this.cacheManager.get<number>(key)) || 1;
    await this.cacheManager.set(key, v + 1, 0);
  }
}
