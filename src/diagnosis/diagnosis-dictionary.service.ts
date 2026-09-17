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
import { DiagnosisDictionary } from './diagnosis-dictionary.entity';
import { CreateDiagnosisDictionaryDto } from './dto/create-diagnosis-dictionary.dto';
import { UpdateDiagnosisDictionaryDto } from './dto/update-diagnosis-dictionary.dto';
import {
  construireIndexRecherche,
  normaliserTexteRecherche,
} from '../common/utils/clinical-text.util';
import { DIAGNOSIS_SYSTEME } from './diagnosis-dictionary.seed';

export interface DiagnosisDictionarySearchResult {
  items: DiagnosisDictionary[];
  total: number;
  query: string;
}

/**
 * 🧾 Référentiel diagnostique hybride (global + structure).
 * - Entrées globales (`userId = null`) partagées par tous les hôpitaux.
 * - Entrées propres à une structure, qui l'emportent à code égal.
 * - Jamais bloquant : un diagnostic absent du référentiel reste saisissable en
 *   texte libre (conservé dans `clinical_diagnosis.origin`).
 */
@Injectable()
export class DiagnosisDictionaryService implements OnModuleInit {
  private readonly logger = new Logger(DiagnosisDictionaryService.name);

  private static readonly SEARCH_MIN_LENGTH = 2;
  private static readonly SEARCH_DEFAULT_LIMIT = 15;
  private static readonly SEARCH_MAX_LIMIT = 50;

  constructor(
    @InjectRepository(DiagnosisDictionary)
    private readonly repo: Repository<DiagnosisDictionary>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seedCatalogue();
    } catch (error) {
      this.logger.error(
        "Échec de l'initialisation du référentiel diagnostique",
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Insère le référentiel système (`userId = null`) s'il est vide. Idempotent. */
  async seedCatalogue(): Promise<void> {
    const count = await this.repo.count({ where: { isSystem: true } });
    if (count > 0) {
      this.logger.log(
        `Référentiel diagnostique déjà initialisé (${count} entrées système).`,
      );
      return;
    }

    const items = DIAGNOSIS_SYSTEME.map((entry) =>
      this.repo.create({
        code: entry.code,
        cim10Code: entry.cim10Code ?? null,
        cim10Parent: entry.cim10Parent ?? null,
        label: entry.label,
        labelNormalise: normaliserTexteRecherche(entry.label),
        synonymes: entry.synonymes ?? [],
        categorie: entry.categorie,
        estChronique: entry.estChronique ?? false,
        estSurveillance: entry.estSurveillance ?? false,
        searchIndex: construireIndexRecherche(
          entry.label,
          entry.synonymes,
          entry.categorie,
          entry.cim10Code,
          entry.code,
        ),
        ordre: entry.ordre ?? 0,
        usageCount: 0,
        isActive: true,
        isSystem: true,
        userId: null,
        source: 'SEED' as any,
      }),
    );

    await this.repo.save(items);
    this.logger.log(
      `✅ Référentiel diagnostique initialisé : ${items.length} entrées système.`,
    );
  }

  /** Recherche rapide (autocomplétion) tenant-aware : global + structure. */
  async search(
    userId: number,
    query?: string,
    categorie?: string,
    limit?: number,
    includeGlobal = true,
  ): Promise<DiagnosisDictionarySearchResult> {
    const normalized = normaliserTexteRecherche(query);
    const safeLimit = Math.min(
      Math.max(limit ?? DiagnosisDictionaryService.SEARCH_DEFAULT_LIMIT, 1),
      DiagnosisDictionaryService.SEARCH_MAX_LIMIT,
    );

    const qb = this.repo
      .createQueryBuilder('d')
      .where('d.isActive = true');

    if (includeGlobal) {
      qb.andWhere('(d.userId IS NULL OR d.userId = :userId)', { userId });
    } else {
      qb.andWhere('d.userId = :userId', { userId });
    }

    if (categorie) {
      qb.andWhere('d.categorie = :categorie', { categorie });
    }

    if (normalized.length >= DiagnosisDictionaryService.SEARCH_MIN_LENGTH) {
      qb.andWhere('d.searchIndex LIKE :terme', { terme: `%${normalized}%` });
    }

    const rows = await qb
      .orderBy('d.ordre', 'ASC')
      .addOrderBy('d.usageCount', 'DESC')
      .addOrderBy('d.label', 'ASC')
      .take(Math.min(safeLimit * 4, 120))
      .getMany();

    const items = this.dedupliquerEtFusionner(rows, userId).slice(0, safeLimit);

    return { items, total: items.length, query: normalized };
  }

  /** Liste paginée (administration du référentiel). */
  async findAll(
    userId: number,
    options: {
      page?: number;
      limit?: number;
      categorie?: string;
      includeGlobal?: boolean;
    } = {},
  ) {
    const page = Math.max(options.page ?? 1, 1);
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);

    const qb = this.repo.createQueryBuilder('d').where('d.isActive = true');
    if (options.includeGlobal === false) {
      qb.andWhere('d.userId = :userId', { userId });
    } else {
      qb.andWhere('(d.userId IS NULL OR d.userId = :userId)', { userId });
    }
    if (options.categorie) {
      qb.andWhere('d.categorie = :categorie', { categorie: options.categorie });
    }

    qb.orderBy('d.categorie', 'ASC')
      .addOrderBy('d.ordre', 'ASC')
      .addOrderBy('d.label', 'ASC')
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

  async findOne(id: number, userId: number): Promise<DiagnosisDictionary> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException('Diagnostic introuvable dans le référentiel');
    }
    if (item.userId != null && item.userId !== userId) {
      throw new ForbiddenException(
        'Accès refusé : ce diagnostic appartient à une autre structure',
      );
    }
    return item;
  }

  async create(
    dto: CreateDiagnosisDictionaryDto,
    userId: number,
    membershipId?: string,
  ): Promise<DiagnosisDictionary> {
    const label = (dto.label ?? '').trim();
    if (!label) {
      throw new BadRequestException('Le libellé est requis');
    }

    const labelNormalise = normaliserTexteRecherche(label);
    const doublon = await this.repo
      .createQueryBuilder('d')
      .where('d.labelNormalise = :labelNormalise', { labelNormalise })
      .andWhere('d.userId = :userId', { userId })
      .andWhere('d.isActive = true')
      .getOne();
    if (doublon) {
      throw new BadRequestException(
        'Ce diagnostic existe déjà dans le référentiel de votre structure',
      );
    }

    const item = this.repo.create({
      code: dto.code?.trim().toUpperCase() || null,
      cim10Code: dto.cim10Code?.trim() || null,
      cim10Parent: dto.cim10Parent?.trim() || null,
      label,
      labelNormalise,
      synonymes: dto.synonymes ?? [],
      categorie: dto.categorie ?? null,
      estChronique: dto.estChronique ?? false,
      estSurveillance: dto.estSurveillance ?? false,
      searchIndex: construireIndexRecherche(
        label,
        dto.synonymes,
        dto.categorie,
        dto.cim10Code,
        dto.code,
      ),
      ordre: dto.ordre ?? 0,
      isActive: dto.isActive ?? true,
      isSystem: false,
      userId,
      createdByMembershipId: membershipId ?? null,
      usageCount: 0,
      referenceVersion: dto.referenceVersion ?? null,
      source: dto.source ?? ('MANUAL' as any),
    });

    return this.repo.save(item);
  }

  async update(
    id: number,
    dto: UpdateDiagnosisDictionaryDto,
    userId: number,
    membershipId?: string,
  ): Promise<DiagnosisDictionary> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException('Diagnostic introuvable dans le référentiel');
    }
    if (item.userId != null && item.userId !== userId) {
      throw new ForbiddenException(
        'Accès refusé : ce diagnostic appartient à une autre structure',
      );
    }

    // Entrée système : l'hôpital obtient une copie locale (copy-on-write),
    // sans impacter les autres structures.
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
    if (dto.cim10Code !== undefined) {
      item.cim10Code = dto.cim10Code ? dto.cim10Code.trim() : null;
    }
    if (dto.cim10Parent !== undefined) {
      item.cim10Parent = dto.cim10Parent ? dto.cim10Parent.trim() : null;
    }
    if (dto.synonymes !== undefined) {
      item.synonymes = dto.synonymes ?? [];
    }
    if (dto.categorie !== undefined) {
      item.categorie = dto.categorie ?? null;
    }
    if (dto.estChronique !== undefined) {
      item.estChronique = dto.estChronique;
    }
    if (dto.estSurveillance !== undefined) {
      item.estSurveillance = dto.estSurveillance;
    }
    if (dto.ordre !== undefined) {
      item.ordre = dto.ordre;
    }
    if (dto.isActive !== undefined) {
      item.isActive = dto.isActive;
    }
    if (dto.referenceVersion !== undefined) {
      item.referenceVersion = dto.referenceVersion ?? null;
    }

    item.searchIndex = construireIndexRecherche(
      item.label,
      item.synonymes,
      item.categorie,
      item.cim10Code,
      item.code,
    );

    return this.repo.save(item);
  }

  /** Désactivation logique : conserve l'historique et l'index. */
  async desactiver(id: number, userId: number): Promise<DiagnosisDictionary> {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException('Diagnostic introuvable dans le référentiel');
    }
    if (item.userId == null || item.userId !== userId) {
      throw new ForbiddenException(
        'Seules les entrées propres à votre structure peuvent être désactivées',
      );
    }
    item.isActive = false;
    return this.repo.save(item);
  }

  /** Incrémente le compteur d'utilisation (ranking des suggestions). */
  async recordUsage(id: number, userId: number): Promise<{ success: boolean }> {
    await this.findOne(id, userId);
    await this.repo.increment({ id }, 'usageCount', 1);
    return { success: true };
  }

  /**
   * ✏️ Copy-on-write : un hôpital qui modifie une entrée système obtient une
   * version locale (`userId = structure`) qui écrase la globale **dans son**
   * référentiel uniquement.
   */
  private async forkerEntreeSysteme(
    source: DiagnosisDictionary,
    dto: UpdateDiagnosisDictionaryDto,
    userId: number,
    membershipId?: string,
  ): Promise<DiagnosisDictionary> {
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
      .createQueryBuilder('d')
      .where('d.userId = :userId', { userId });
    if (code) {
      qb.andWhere('d.code = :code', { code });
    } else {
      qb.andWhere('d.labelNormalise = :labelNormalise', { labelNormalise });
    }
    let cible: DiagnosisDictionary | null = await qb.getOne();

    if (!cible) {
      cible = new DiagnosisDictionary();
      cible.userId = userId;
      cible.isSystem = false;
      cible.usageCount = 0;
      cible.createdByMembershipId = membershipId ?? null;
    }

    cible.label = label;
    cible.labelNormalise = labelNormalise;
    cible.code = code ?? null;
    cible.cim10Code =
      dto.cim10Code !== undefined
        ? dto.cim10Code
          ? dto.cim10Code.trim()
          : null
        : source.cim10Code ?? null;
    cible.cim10Parent =
      dto.cim10Parent !== undefined
        ? dto.cim10Parent
          ? dto.cim10Parent.trim()
          : null
        : source.cim10Parent ?? null;
    cible.synonymes =
      dto.synonymes !== undefined ? dto.synonymes ?? [] : source.synonymes ?? [];
    cible.categorie =
      dto.categorie !== undefined
        ? dto.categorie ?? null
        : source.categorie ?? null;
    cible.estChronique =
      dto.estChronique !== undefined
        ? dto.estChronique
        : source.estChronique;
    cible.estSurveillance =
      dto.estSurveillance !== undefined
        ? dto.estSurveillance
        : source.estSurveillance;
    cible.ordre = dto.ordre !== undefined ? dto.ordre : source.ordre ?? 0;
    cible.isActive = dto.isActive !== undefined ? dto.isActive : true;
    cible.referenceVersion =
      dto.referenceVersion !== undefined
        ? dto.referenceVersion ?? null
        : source.referenceVersion ?? null;
    cible.isSystem = false;
    cible.searchIndex = construireIndexRecherche(
      cible.label,
      cible.synonymes,
      cible.categorie,
      cible.cim10Code,
      cible.code,
    );

    return this.repo.save(cible);
  }

  /**
   * Fusionne global + structure : une entrée de structure écrase l'entrée
   * globale de même code (ou même libellé normalisé).
   */
  private dedupliquerEtFusionner(
    rows: DiagnosisDictionary[],
    structureId: number,
  ): DiagnosisDictionary[] {
    const merged = new Map<string, DiagnosisDictionary>();

    for (const item of rows) {
      const key = (
        item.code || item.labelNormalise || String(item.id)
      ).toLowerCase();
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
