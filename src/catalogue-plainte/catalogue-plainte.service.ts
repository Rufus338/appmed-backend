import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CataloguePlainte } from './catalogue-plainte.entity';
import { CreateCataloguePlainteDto } from './dto/create-catalogue-plainte.dto';
import { UpdateCataloguePlainteDto } from './dto/update-catalogue-plainte.dto';
import {
  construireIndexRecherche,
  normaliserTexteRecherche,
} from '../common/utils/clinical-text.util';
import { PLAINTES_SYSTEME } from './catalogue-plainte.seed';

export interface CataloguePlainteSearchResult {
  items: CataloguePlainte[];
  total: number;
  query: string;
}

/**
 * 📋 Catalogue des plaintes / symptômes.
 * - Entrées globales (userId = null) + entrées propres à une structure.
 * - Recherche rapide via colonne normalisée indexée pg_trgm.
 * - Jamais bloquant : une plainte absente du catalogue peut être saisie librement.
 */
@Injectable()
export class CataloguePlainteService implements OnModuleInit {
  private readonly logger = new Logger(CataloguePlainteService.name);

  private static readonly SEARCH_MIN_LENGTH = 2;
  private static readonly SEARCH_DEFAULT_LIMIT = 15;
  private static readonly SEARCH_MAX_LIMIT = 50;

  constructor(
    @InjectRepository(CataloguePlainte)
    private readonly repo: Repository<CataloguePlainte>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seedCatalogue();
    } catch (error) {
      this.logger.error(
        "Échec de l'initialisation du catalogue des plaintes",
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Insère le catalogue système (userId = null) s'il est vide. */
  async seedCatalogue(): Promise<void> {
    const count = await this.repo.count({ where: { isSystem: true } });
    if (count > 0) {
      this.logger.log(
        `Catalogue des plaintes déjà initialisé (${count} entrées système).`,
      );
      return;
    }

    const items = PLAINTES_SYSTEME.map((entry) =>
      this.repo.create({
        code: entry.code,
        label: entry.label,
        labelNormalise: normaliserTexteRecherche(entry.label),
        synonymes: entry.synonymes ?? [],
        categorie: entry.categorie,
        searchIndex: construireIndexRecherche(
          entry.label,
          entry.synonymes,
          entry.categorie,
        ),
        ordre: entry.ordre ?? 0,
        isActive: true,
        isSystem: true,
        userId: null,
        usageCount: 0,
      }),
    );

    await this.repo.save(items);
    this.logger.log(
      `✅ Catalogue des plaintes initialisé : ${items.length} entrées système.`,
    );
  }

  /**
   * Recherche rapide (autocomplétion).
   * Tenant-aware : global + structure courante uniquement.
   */
  async search(
    userId: number,
    query?: string,
    categorie?: string,
    limit?: number,
  ): Promise<CataloguePlainteSearchResult> {
    const normalized = normaliserTexteRecherche(query);
    const safeLimit = Math.min(
      Math.max(limit ?? CataloguePlainteService.SEARCH_DEFAULT_LIMIT, 1),
      CataloguePlainteService.SEARCH_MAX_LIMIT,
    );

    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.isActive = true')
      .andWhere('(c.userId IS NULL OR c.userId = :userId)', { userId });

    if (categorie) {
      qb.andWhere('c.categorie = :categorie', { categorie });
    }

    if (normalized.length >= CataloguePlainteService.SEARCH_MIN_LENGTH) {
      qb.andWhere('c.searchIndex LIKE :terme', { terme: `%${normalized}%` });
    }

    const rows = await qb
      .orderBy('c.ordre', 'ASC')
      .addOrderBy('c.usageCount', 'DESC')
      .addOrderBy('c.label', 'ASC')
      .take(Math.min(safeLimit * 4, 120))
      .getMany();

    const items = this.dedupliquerEtFusionner(rows, userId).slice(0, safeLimit);

    return { items, total: items.length, query: normalized };
  }

  /** Liste paginée simple (administration du catalogue). */
  async findAll(
    userId: number,
    options: { page?: number; limit?: number; categorie?: string; includeGlobal?: boolean } = {},
  ) {
    const page = Math.max(options.page ?? 1, 1);
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);

    const qb = this.repo.createQueryBuilder('c').where('c.isActive = true');
    if (options.includeGlobal === false) {
      qb.andWhere('c.userId = :userId', { userId });
    } else {
      qb.andWhere('(c.userId IS NULL OR c.userId = :userId)', { userId });
    }
    if (options.categorie) {
      qb.andWhere('c.categorie = :categorie', { categorie: options.categorie });
    }

    qb.orderBy('c.categorie', 'ASC')
      .addOrderBy('c.ordre', 'ASC')
      .addOrderBy('c.label', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [raw, total] = await qb.getManyAndCount();
    const items = this.dedupliquerEtFusionner(raw, userId);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: number, userId: number): Promise<CataloguePlainte> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException('Plainte introuvable dans le catalogue');
    }
    if (item.userId != null && item.userId !== userId) {
      throw new ForbiddenException(
        "Accès refusé : cette plainte appartient à une autre structure",
      );
    }
    return item;
  }

  async create(
    dto: CreateCataloguePlainteDto,
    userId: number,
    membershipId?: string,
  ): Promise<CataloguePlainte> {
    const label = (dto.label ?? '').trim();
    if (!label) {
      throw new BadRequestException('Le libellé est requis');
    }

    const labelNormalise = normaliserTexteRecherche(label);
    // ✅ Contrôle de doublon limité à la STRUCTURE : un hôpital peut créer sa
    //    propre version d'une plainte système (elle écrase alors la globale).
    const doublon = await this.repo
      .createQueryBuilder('c')
      .where('c.labelNormalise = :labelNormalise', { labelNormalise })
      .andWhere('c.userId = :userId', { userId })
      .andWhere('c.isActive = true')
      .getOne();
    if (doublon) {
      throw new BadRequestException(
        'Cette plainte existe déjà dans le catalogue de votre structure',
      );
    }

    const item = this.repo.create({
      code: dto.code?.trim().toUpperCase() || null,
      label,
      labelNormalise,
      synonymes: dto.synonymes ?? [],
      categorie: dto.categorie ?? null,
      searchIndex: construireIndexRecherche(
        label,
        dto.synonymes,
        dto.categorie,
      ),
      ordre: dto.ordre ?? 0,
      isActive: dto.isActive ?? true,
      isSystem: false,
      userId,
      createdByMembershipId: membershipId ?? null,
      usageCount: 0,
    });

    return this.repo.save(item);
  }

  async update(
    id: number,
    dto: UpdateCataloguePlainteDto,
    userId: number,
    membershipId?: string,
  ): Promise<CataloguePlainte> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException('Plainte introuvable dans le catalogue');
    }
    // Une autre structure ne peut jamais modifier nos données.
    if (item.userId != null && item.userId !== userId) {
      throw new ForbiddenException(
        'Accès refusé : cette plainte appartient à une autre structure',
      );
    }

    // ✅ Entrée système/globale : l'hôpital peut la modifier, on crée (ou met à
    //    jour) une copie propre à la structure pour ne pas impacter les autres.
    if (item.userId == null) {
      return this.forkerEntreeSysteme(item, dto, userId, membershipId);
    }

    if (dto.label !== undefined) {
      const label = dto.label.trim();
      if (!label) {
        throw new BadRequestException('Le libellé est requis');
      }
      item.label = label;
      item.labelNormalise = normaliserTexteRecherche(label);
    }
    if (dto.code !== undefined) {
      item.code = dto.code ? dto.code.trim().toUpperCase() : null;
    }
    if (dto.synonymes !== undefined) {
      item.synonymes = dto.synonymes ?? [];
    }
    if (dto.categorie !== undefined) {
      item.categorie = dto.categorie ?? null;
    }
    if (dto.ordre !== undefined) {
      item.ordre = dto.ordre;
    }
    if (dto.isActive !== undefined) {
      item.isActive = dto.isActive;
    }

    item.searchIndex = construireIndexRecherche(
      item.label,
      item.synonymes,
      item.categorie,
    );

    return this.repo.save(item);
  }

  /** Désactivation logique : conserve l'historique et l'index. */
  async desactiver(id: number, userId: number): Promise<CataloguePlainte> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException('Plainte introuvable dans le catalogue');
    }
    if (item.userId == null || item.userId !== userId) {
      throw new ForbiddenException(
        'Seules les entrées propres à votre structure peuvent être désactivées',
      );
    }
    item.isActive = false;
    return this.repo.save(item);
  }

  /**
   * ✏️ Copie-sur-écriture : un hôpital qui modifie une plainte système obtient
   * une version locale (userId = structure) qui écrase la globale dans son
   * catalogue, sans modifier le catalogue des autres hôpitaux.
   */
  private async forkerEntreeSysteme(
    source: CataloguePlainte,
    dto: UpdateCataloguePlainteDto,
    userId: number,
    membershipId?: string,
  ): Promise<CataloguePlainte> {
    const label = dto.label !== undefined ? dto.label.trim() : source.label;
    if (!label) {
      throw new BadRequestException('Le libellé est requis');
    }
    const labelNormalise = normaliserTexteRecherche(label);
    const code =
      dto.code !== undefined
        ? dto.code
          ? dto.code.trim().toUpperCase()
          : null
        : source.code;

    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.userId = :userId', { userId });
    if (code) {
      qb.andWhere('c.code = :code', { code });
    } else {
      qb.andWhere('c.labelNormalise = :labelNormalise', { labelNormalise });
    }
    let cible: CataloguePlainte | null = await qb.getOne();

    if (!cible) {
      cible = new CataloguePlainte();
      cible.userId = userId;
      cible.isSystem = false;
      cible.usageCount = 0;
      cible.createdByMembershipId = membershipId ?? null;
    }

    cible.label = label;
    cible.labelNormalise = labelNormalise;
    cible.code = code ?? null;
    cible.synonymes =
      dto.synonymes !== undefined ? dto.synonymes ?? [] : source.synonymes ?? [];
    cible.categorie =
      dto.categorie !== undefined
        ? dto.categorie ?? null
        : source.categorie ?? null;
    cible.ordre = dto.ordre !== undefined ? dto.ordre : source.ordre ?? 0;
    cible.isActive = dto.isActive !== undefined ? dto.isActive : true;
    cible.isSystem = false;
    cible.searchIndex = construireIndexRecherche(
      cible.label,
      cible.synonymes,
      cible.categorie,
    );

    return this.repo.save(cible);
  }

  /** Incrémente le compteur d'utilisation (télémétrie de pertinence). */
  async recordUsage(id: number, userId: number): Promise<{ success: boolean }> {
    await this.findOne(id, userId);
    await this.repo.increment({ id }, 'usageCount', 1);
    return { success: true };
  }

  /**
   * Fusionne global + structure : une entrée de structure écrase l'entrée
   * globale de même code (ou même libellé normalisé).
   */
  private dedupliquerEtFusionner(
    rows: CataloguePlainte[],
    structureId: number,
  ): CataloguePlainte[] {
    const merged = new Map<string, CataloguePlainte>();

    for (const item of rows) {
      const key = (item.code || item.labelNormalise || String(item.id)).toLowerCase();
      const existing = merged.get(key);
      if (!existing) {
        merged.set(key, item);
        continue;
      }
      if (item.userId === structureId && existing.userId !== structureId) {
        merged.set(key, item);
      }
    }

    return Array.from(merged.values());
  }
}
