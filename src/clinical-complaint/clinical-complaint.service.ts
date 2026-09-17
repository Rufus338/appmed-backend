import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { ClinicalComplaint } from './clinical-complaint.entity';
import { CataloguePlainte } from '../catalogue-plainte/catalogue-plainte.entity';
import { ComplaintInputDto } from './dto/complaint-input.dto';
import {
  normaliserCleClinique,
  normaliserTexteRecherche,
} from '../common/utils/clinical-text.util';
import {
  ComplaintMappingStatus,
  ComplaintNature,
  ComplaintStatus,
} from './enums/clinical-complaint.enums';
import { DiagnosisEncounterType } from '../clinical-diagnosis/enums/clinical-diagnosis.enums';

export interface ReplaceComplaintsInput {
  tenantId: number;
  patientId: number;
  encounterType: DiagnosisEncounterType;
  encounterId: number;
  createdByMembershipId?: string | null;
  complaints: ComplaintInputDto[];
  /** EntityManager transactionnel optionnel (même transaction que la rencontre). */
  manager?: EntityManager;
}

export interface ReplaceComplaintsResult {
  created: number;
  archived: number;
  items: ClinicalComplaint[];
}

/**
 * 💬 Plaintes/symptômes/signes, séparés des diagnostics.
 *
 * Remplacement simple : les lignes courantes de la rencontre sont
 * **archivées logiquement** (`deletedAt`), jamais supprimées physiquement.
 */
@Injectable()
export class ClinicalComplaintService {
  constructor(
    @InjectRepository(ClinicalComplaint)
    private readonly repo: Repository<ClinicalComplaint>,
    @InjectRepository(CataloguePlainte)
    private readonly catalogueRepository: Repository<CataloguePlainte>,
  ) {}

  async replaceForEncounter(
    input: ReplaceComplaintsInput,
  ): Promise<ReplaceComplaintsResult> {
    const complaints = input.complaints ?? [];
    if (complaints.length === 0) {
      return { created: 0, archived: 0, items: [] };
    }

    const repo = input.manager
      ? input.manager.getRepository(ClinicalComplaint)
      : this.repo;

    const existing = await repo.find({
      where: {
        tenantId: input.tenantId,
        encounterType: input.encounterType,
        encounterId: input.encounterId,
      },
    });
    if (existing.length > 0) {
      await repo.softRemove(existing);
    }

    const seen = new Set<string>();
    const toCreate: ClinicalComplaint[] = [];

    for (const dto of complaints) {
      const nature = dto.nature ?? ComplaintNature.PLAINTE;
      const resolved = await this.resolve(input.tenantId, dto, nature);
      const identity = `${nature}|${resolved.dictionaryId ?? resolved.normalizedKey}`;
      if (seen.has(identity)) {
        continue;
      }
      seen.add(identity);

      toCreate.push(
        repo.create({
          tenantId: input.tenantId,
          patientId: input.patientId,
          encounterType: input.encounterType,
          encounterId: input.encounterId,
          dictionaryId: resolved.dictionaryId,
          nature,
          label: resolved.label,
          normalizedKey: resolved.normalizedKey,
          origin: (dto.label ?? '').trim() || null,
          mappingStatus: resolved.mappingStatus,
          confidence: resolved.confidence,
          status: ComplaintStatus.ACTIVE,
          createdByMembershipId: input.createdByMembershipId ?? null,
        }),
      );
    }

    const saved = await repo.save(toCreate);
    return { created: saved.length, archived: existing.length, items: saved };
  }

  /**
   * ➕ Ajout manuel d'une plainte SANS archiver les existantes.
   * Utilisé par `POST /clinical-complaints` ; la garde d'unicité
   * (`UQ_CLINICAL_COMPLAINT_CURRENT`) empêche le doublon.
   */
  async appendComplaint(
    input: ReplaceComplaintsInput,
  ): Promise<ClinicalComplaint> {
    const complaint = (input.complaints ?? [])[0];
    if (!complaint) {
      throw new BadRequestException('Une plainte est requise');
    }

    const nature = complaint.nature ?? ComplaintNature.PLAINTE;
    const resolved = await this.resolve(input.tenantId, complaint, nature);
    const existing = await this.repo.findOne({
      where: {
        tenantId: input.tenantId,
        encounterType: input.encounterType,
        encounterId: input.encounterId,
        nature,
        normalizedKey: resolved.normalizedKey,
      },
    });
    if (existing) {
      return existing;
    }

    return this.repo.save(
      this.repo.create({
        tenantId: input.tenantId,
        patientId: input.patientId,
        encounterType: input.encounterType,
        encounterId: input.encounterId,
        dictionaryId: resolved.dictionaryId,
        nature,
        label: resolved.label,
        normalizedKey: resolved.normalizedKey,
        origin: (complaint.label ?? '').trim() || null,
        mappingStatus: resolved.mappingStatus,
        confidence: resolved.confidence,
        status: ComplaintStatus.ACTIVE,
        createdByMembershipId: input.createdByMembershipId ?? null,
      }),
    );
  }

  async findForEncounter(
    tenantId: number,
    encounterType: DiagnosisEncounterType,
    encounterId: number,
  ): Promise<ClinicalComplaint[]> {
    return this.repo.find({
      where: { tenantId, encounterType, encounterId },
      order: { createdAt: 'ASC' },
    });
  }

  async findReviewQueue(
    tenantId: number,
    mappingStatus: ComplaintMappingStatus = ComplaintMappingStatus.UNMAPPED,
    page = 1,
    limit = 50,
  ) {
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const statuses =
      mappingStatus === ComplaintMappingStatus.AUTO_FUZZY
        ? [ComplaintMappingStatus.AUTO_FUZZY]
        : [ComplaintMappingStatus.UNMAPPED];

    const [items, total] = await this.repo.findAndCount({
      where: { tenantId, mappingStatus: In(statuses) },
      order: { createdAt: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  async mapToCatalogue(
    id: number,
    dictionaryId: number,
    tenantId: number,
  ): Promise<ClinicalComplaint> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException('Plainte introuvable');
    }
    if (row.tenantId !== tenantId) {
      throw new ForbiddenException(
        'Accès refusé : cette plainte appartient à une autre structure',
      );
    }

    const entry = await this.catalogueRepository.findOne({ where: { id: dictionaryId } });
    if (!entry) {
      throw new NotFoundException('Entrée introuvable dans le catalogue des plaintes');
    }
    if (entry.userId != null && entry.userId !== tenantId) {
      throw new ForbiddenException(
        'Accès refusé : cette entrée appartient à une autre structure',
      );
    }

    row.dictionaryId = entry.id;
    row.label = entry.label;
    row.nature = entry.nature ?? row.nature;
    row.mappingStatus = ComplaintMappingStatus.REVIEWED;
    row.confidence = 100;
    return this.repo.save(row);
  }

  private async resolve(
    tenantId: number,
    dto: ComplaintInputDto,
    nature: ComplaintNature,
  ) {
    const origin = (dto.label ?? '').trim();
    const normalizedKey = normaliserCleClinique(origin) || 'unknown';

    if (dto.dictionaryId) {
      const entry = await this.catalogueRepository.findOne({
        where: { id: dto.dictionaryId },
      });
      if (!entry) {
        return {
          dictionaryId: null,
          label: origin,
          normalizedKey,
          mappingStatus: ComplaintMappingStatus.UNMAPPED,
          confidence: null,
        };
      }
      if (entry.userId != null && entry.userId !== tenantId) {
        throw new ForbiddenException(
          'Accès refusé : cette entrée appartient à une autre structure',
        );
      }
      return {
        dictionaryId: entry.id,
        label: entry.label,
        normalizedKey:
          normaliserCleClinique(entry.labelNormalise) || normalizedKey,
        mappingStatus: ComplaintMappingStatus.MANUAL_SELECTED,
        confidence: 100,
      };
    }

    const searchKey = normaliserTexteRecherche(origin);
    if (!searchKey) {
      return {
        dictionaryId: null,
        label: origin,
        normalizedKey: 'unknown',
        mappingStatus: ComplaintMappingStatus.UNMAPPED,
        confidence: null,
      };
    }

    const exact = await this.catalogueRepository
      .createQueryBuilder('c')
      .where('c.isActive = true')
      .andWhere('(c.userId IS NULL OR c.userId = :tenantId)', { tenantId })
      .andWhere('c.labelNormalise = :searchKey', { searchKey })
      .andWhere('c.nature = :nature', { nature })
      .orderBy('c.usageCount', 'DESC')
      .take(1)
      .getOne();

    if (exact) {
      return {
        dictionaryId: exact.id,
        label: exact.label,
        normalizedKey:
          normaliserCleClinique(exact.labelNormalise) || normalizedKey,
        mappingStatus: ComplaintMappingStatus.AUTO_EXACT,
        confidence: 100,
      };
    }

    const fuzzy = await this.catalogueRepository
      .createQueryBuilder('c')
      .where('c.isActive = true')
      .andWhere('(c.userId IS NULL OR c.userId = :tenantId)', { tenantId })
      .andWhere('c.nature = :nature', { nature })
      .andWhere('c.searchIndex LIKE :like', { like: `%${searchKey}%` })
      .orderBy('c.usageCount', 'DESC')
      .take(3)
      .getMany();

    if (fuzzy.length > 0) {
      return {
        dictionaryId: fuzzy[0]!.id,
        label: fuzzy[0]!.label,
        normalizedKey:
          normaliserCleClinique(fuzzy[0]!.labelNormalise) || normalizedKey,
        mappingStatus: ComplaintMappingStatus.AUTO_FUZZY,
        confidence: 60,
      };
    }

    return {
      dictionaryId: null,
      label: origin,
      normalizedKey,
      mappingStatus: ComplaintMappingStatus.UNMAPPED,
      confidence: null,
    };
  }
}
