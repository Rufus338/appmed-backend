import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { TreatmentProtocol } from './entities/treatment-protocol.entity';
import { ProtocolItem } from './entities/protocol-item.entity';
import { Medicament } from '../pharmacie/medicament.entity';
import { CreateTreatmentProtocolDto } from './dto/create-treatment-protocol.dto';
import { UpdateTreatmentProtocolDto } from './dto/update-treatment-protocol.dto';
import { ProtocolItemDto } from './dto/protocol-item.dto';
import {
  construireIndexRecherche,
  normaliserTexteRecherche,
} from '../common/utils/clinical-text.util';
import { PROTOCOLES_SYSTEME } from './treatment-protocol.seed';

/** Ligne prête à préremplir une ordonnance (format MedicamentDto existant). */
export interface ProtocoleMedicamentPrefill {
  medicamentId: number | null;
  nom: string;
  dci?: string;
  forme: string;
  dosage?: string;
  frequence: string;
  duree?: string;
  voieAdministration?: string;
  indication?: string;
  quantite?: number;
  instructions?: string;
  /** false = médicament introuvable au catalogue de la structure (ligne à compléter). */
  resolved: boolean;
}

export interface ProtocoleApplicationResult {
  protocolId: number;
  protocolVersion: number;
  code: string | null;
  nom: string;
  indication: string | null;
  categorie: string | null;
  medicaments: ProtocoleMedicamentPrefill[];
  /** true si au moins une ligne est incomplète (hors catalogue / forme / fréquence). */
  incomplet: boolean;
  snapshot: Record<string, any>;
}

/**
 * 💊 Protocoles thérapeutiques.
 * - Global (userId = null) + propre à une structure.
 * - L'application préremplit une ordonnance : elle ne prescrit jamais seule.
 */
@Injectable()
export class TreatmentProtocolService implements OnModuleInit {
  private readonly logger = new Logger(TreatmentProtocolService.name);

  private static readonly SEARCH_MIN_LENGTH = 1;
  private static readonly SEARCH_DEFAULT_LIMIT = 20;
  private static readonly SEARCH_MAX_LIMIT = 50;

  constructor(
    @InjectRepository(TreatmentProtocol)
    private readonly protocolRepo: Repository<TreatmentProtocol>,
    @InjectRepository(ProtocolItem)
    private readonly itemRepo: Repository<ProtocolItem>,
    @InjectRepository(Medicament)
    private readonly medicamentRepo: Repository<Medicament>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seedProtocoles();
    } catch (error) {
      this.logger.error(
        "Échec de l'initialisation des protocoles système",
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Insère les protocoles système s'il n'en existe aucun. */
  async seedProtocoles(): Promise<void> {
    const count = await this.protocolRepo.count({ where: { isSystem: true } });
    if (count > 0) {
      this.logger.log(`Protocoles système déjà initialisés (${count}).`);
      return;
    }

    for (const proto of PROTOCOLES_SYSTEME) {
      const protocol = this.protocolRepo.create({
        code: proto.code,
        nom: proto.nom,
        nomNormalise: normaliserTexteRecherche(proto.nom),
        indication: proto.indication,
        categorie: proto.categorie,
        description: proto.description ?? null,
        version: 1,
        isActive: true,
        isSystem: true,
        userId: null,
        searchIndex: construireIndexRecherche(
          proto.nom,
          proto.indication,
          proto.categorie,
        ),
        createdByMembershipId: null,
      });
      const saved = await this.protocolRepo.save(protocol);

      const items = proto.items.map((item, index) =>
        this.itemRepo.create({
          protocolId: saved.id,
          medicamentId: null,
          nomMedicamentSnapshot: item.nom,
          forme: item.forme ?? null,
          ordre: index,
          dose: item.dose ?? null,
          doseUnite: item.doseUnite ?? null,
          voieAdministration: item.voieAdministration ?? null,
          frequence: item.frequence,
          duree: item.duree ?? null,
          dureeUnite: item.dureeUnite ?? null,
          quantite: item.quantite ?? null,
          instructions: item.instructions ?? null,
        }),
      );
      await this.itemRepo.save(items);
    }

    this.logger.log(
      `✅ Protocoles système initialisés : ${PROTOCOLES_SYSTEME.length}.`,
    );
  }

  async search(
    userId: number,
    query?: string,
    categorie?: string,
    limit?: number,
  ): Promise<{ items: Partial<TreatmentProtocol>[]; total: number }> {
    const normalized = normaliserTexteRecherche(query);
    const safeLimit = Math.min(
      Math.max(limit ?? TreatmentProtocolService.SEARCH_DEFAULT_LIMIT, 1),
      TreatmentProtocolService.SEARCH_MAX_LIMIT,
    );

    const qb = this.protocolRepo
      .createQueryBuilder('p')
      .where('p.isActive = true')
      .andWhere('(p.userId IS NULL OR p.userId = :userId)', { userId });

    if (categorie) {
      qb.andWhere('p.categorie = :categorie', { categorie });
    }
    if (normalized.length >= TreatmentProtocolService.SEARCH_MIN_LENGTH) {
      qb.andWhere('p.searchIndex LIKE :terme', { terme: `%${normalized}%` });
    }

    const rows = await qb
      .orderBy('p.nom', 'ASC')
      .take(Math.min(safeLimit * 3, 120))
      .getMany();

    const items = this.dedupliquer(rows, userId)
      .slice(0, safeLimit)
      .map((p) => ({
        id: p.id,
        code: p.code,
        nom: p.nom,
        indication: p.indication,
        categorie: p.categorie,
        version: p.version,
        isSystem: p.isSystem,
      }));

    return { items, total: items.length };
  }

  async findAll(
    userId: number,
    options: { page?: number; limit?: number; categorie?: string } = {},
  ) {
    const page = Math.max(options.page ?? 1, 1);
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);

    const qb = this.protocolRepo
      .createQueryBuilder('p')
      .where('p.isActive = true')
      .andWhere('(p.userId IS NULL OR p.userId = :userId)', { userId });

    if (options.categorie) {
      qb.andWhere('p.categorie = :categorie', { categorie: options.categorie });
    }

    qb.orderBy('p.categorie', 'ASC')
      .addOrderBy('p.nom', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return { items: this.dedupliquer(rows, userId), total, page, limit };
  }

  async findOne(id: number, userId: number): Promise<TreatmentProtocol> {
    const protocol = await this.protocolRepo.findOne({ where: { id } });
    if (!protocol) {
      throw new NotFoundException('Protocole introuvable');
    }
    if (protocol.userId != null && protocol.userId !== userId) {
      throw new ForbiddenException(
        'Accès refusé : ce protocole appartient à une autre structure',
      );
    }
    protocol.items = await this.itemRepo.find({
      where: { protocolId: id },
      order: { ordre: 'ASC' },
    });
    return protocol;
  }

  async create(
    dto: CreateTreatmentProtocolDto,
    userId: number,
    membershipId?: string,
  ): Promise<TreatmentProtocol> {
    if (!dto.items?.length) {
      throw new BadRequestException('Au moins un médicament est requis');
    }

    const nom = dto.nom.trim();
    const nomNormalise = normaliserTexteRecherche(nom);
    const doublon = await this.protocolRepo
      .createQueryBuilder('p')
      .where('p.userId = :userId', { userId })
      .andWhere('p.nomNormalise = :nomNormalise', { nomNormalise })
      .andWhere('p.isActive = true')
      .getOne();
    if (doublon) {
      throw new BadRequestException(
        'Un protocole portant ce nom existe déjà dans votre structure',
      );
    }

    return this.protocolRepo.manager.transaction(async (manager) => {
      const protocol = manager.create(TreatmentProtocol, {
        code: dto.code?.trim().toUpperCase() || null,
        nom,
        nomNormalise,
        indication: dto.indication ?? null,
        categorie: dto.categorie ?? null,
        description: dto.description ?? null,
        version: dto.version ?? 1,
        isActive: true,
        isSystem: false,
        userId,
        createdByMembershipId: membershipId ?? null,
        searchIndex: construireIndexRecherche(
          dto.nom,
          dto.indication,
          dto.categorie,
        ),
      });
      const saved = await manager.save(protocol);

      const items = await this.construireItems(
        manager,
        saved.id,
        dto.items,
        userId,
      );
      await manager.save(items);
      saved.items = items;
      return saved;
    });
  }

  async update(
    id: number,
    dto: UpdateTreatmentProtocolDto,
    userId: number,
    membershipId?: string,
  ): Promise<TreatmentProtocol> {
    const protocol = await this.protocolRepo.findOne({ where: { id } });
    if (!protocol) {
      throw new NotFoundException('Protocole introuvable');
    }
    // Une autre structure ne peut jamais modifier nos protocoles.
    if (protocol.userId != null && protocol.userId !== userId) {
      throw new ForbiddenException(
        'Accès refusé : ce protocole appartient à une autre structure',
      );
    }

    // ✅ Protocole système/global : l'hôpital peut le modifier, on crée (ou met
    //    à jour) une copie propre à la structure, sans impacter les autres.
    if (protocol.userId == null) {
      return this.forkerProtocoleSysteme(
        protocol,
        dto,
        userId,
        membershipId,
      );
    }

    return this.protocolRepo.manager.transaction(async (manager) => {
      if (dto.nom !== undefined) {
        protocol.nom = dto.nom.trim();
        protocol.nomNormalise = normaliserTexteRecherche(protocol.nom);
      }
      if (dto.code !== undefined) {
        protocol.code = dto.code ? dto.code.trim().toUpperCase() : null;
      }
      if (dto.indication !== undefined) protocol.indication = dto.indication ?? null;
      if (dto.categorie !== undefined) protocol.categorie = dto.categorie ?? null;
      if (dto.description !== undefined) protocol.description = dto.description ?? null;
      protocol.version = dto.version ?? protocol.version + 1;
      protocol.searchIndex = construireIndexRecherche(
        protocol.nom,
        protocol.indication,
        protocol.categorie,
      );
      await manager.save(protocol);

      if (dto.items) {
        if (!dto.items.length) {
          throw new BadRequestException('Au moins un médicament est requis');
        }
        await manager.delete(ProtocolItem, { protocolId: id });
        const items = await this.construireItems(manager, id, dto.items, userId);
        await manager.save(items);
        protocol.items = items;
      } else {
        protocol.items = await manager.find(ProtocolItem, {
          where: { protocolId: id },
          order: { ordre: 'ASC' },
        });
      }

      return protocol;
    });
  }

  /**
   * ✏️ Copie-sur-écriture : un hôpital qui modifie un protocole système obtient
   * une version locale (userId = structure) avec ses propres lignes, qui écrase
   * le protocole global dans son périmètre, sans impacter les autres hôpitaux.
   */
  private async forkerProtocoleSysteme(
    source: TreatmentProtocol,
    dto: UpdateTreatmentProtocolDto,
    userId: number,
    membershipId?: string,
  ): Promise<TreatmentProtocol> {
    return this.protocolRepo.manager.transaction(async (manager) => {
      const nom = dto.nom !== undefined ? dto.nom.trim() : source.nom;
      if (!nom) {
        throw new BadRequestException('Le nom du protocole est requis');
      }
      const nomNormalise = normaliserTexteRecherche(nom);
      const code =
        dto.code !== undefined
          ? dto.code
            ? dto.code.trim().toUpperCase()
            : null
          : source.code;

      const qb = manager
        .createQueryBuilder(TreatmentProtocol, 'p')
        .where('p.userId = :userId', { userId });
      if (code) {
        qb.andWhere('p.code = :code', { code });
      } else {
        qb.andWhere('p.nomNormalise = :nomNormalise', { nomNormalise });
      }
      let cible: TreatmentProtocol | null = await qb.getOne();
      const estNouvelleCopie = !cible;

      if (!cible) {
        cible = new TreatmentProtocol();
        cible.userId = userId;
        cible.isSystem = false;
        cible.isActive = true;
        cible.version = 1;
        cible.createdByMembershipId = membershipId ?? null;
      }

      cible.nom = nom;
      cible.nomNormalise = nomNormalise;
      cible.code = code ?? null;
      cible.indication =
        dto.indication !== undefined
          ? dto.indication ?? null
          : source.indication ?? null;
      cible.categorie =
        dto.categorie !== undefined
          ? dto.categorie ?? null
          : source.categorie ?? null;
      cible.description =
        dto.description !== undefined
          ? dto.description ?? null
          : source.description ?? null;
      cible.version = dto.version ?? (estNouvelleCopie ? 1 : cible.version + 1);
      cible.isSystem = false;
      cible.isActive = true;
      cible.searchIndex = construireIndexRecherche(
        cible.nom,
        cible.indication,
        cible.categorie,
      );
      const saved = await manager.save(cible);

      if (dto.items) {
        if (!dto.items.length) {
          throw new BadRequestException('Au moins un médicament est requis');
        }
        await manager.delete(ProtocolItem, { protocolId: saved.id });
        const items = await this.construireItems(
          manager,
          saved.id,
          dto.items,
          userId,
        );
        await manager.save(items);
        saved.items = items;
      } else if (estNouvelleCopie) {
        // Copier les lignes du protocole système dans la copie locale.
        const sourceItems = await manager.find(ProtocolItem, {
          where: { protocolId: source.id },
          order: { ordre: 'ASC' },
        });
        const copies = sourceItems.map((it) =>
          manager.create(ProtocolItem, {
            protocolId: saved.id,
            medicamentId: it.medicamentId ?? null,
            nomMedicamentSnapshot: it.nomMedicamentSnapshot,
            forme: it.forme ?? null,
            ordre: it.ordre,
            dose: it.dose ?? null,
            doseUnite: it.doseUnite ?? null,
            voieAdministration: it.voieAdministration ?? null,
            frequence: it.frequence ?? null,
            duree: it.duree ?? null,
            dureeUnite: it.dureeUnite ?? null,
            quantite: it.quantite ?? null,
            instructions: it.instructions ?? null,
          }),
        );
        await manager.save(copies);
        saved.items = copies;
      } else {
        saved.items = await manager.find(ProtocolItem, {
          where: { protocolId: saved.id },
          order: { ordre: 'ASC' },
        });
      }

      return saved;
    });
  }

  async desactiver(id: number, userId: number): Promise<TreatmentProtocol> {
    const protocol = await this.protocolRepo.findOne({ where: { id } });
    if (!protocol) {
      throw new NotFoundException('Protocole introuvable');
    }
    if (protocol.userId == null || protocol.userId !== userId) {
      throw new ForbiddenException(
        'Seuls les protocoles propres à votre structure peuvent être désactivés',
      );
    }
    protocol.isActive = false;
    return this.protocolRepo.save(protocol);
  }

  /**
   * Prépare le préremplissage d'une ordonnance à partir d'un protocole.
   * ⚠️ N'écrit AUCUNE ordonnance : le prescripteur contrôle puis valide.
   */
  async appliquer(
    id: number,
    userId: number,
  ): Promise<ProtocoleApplicationResult> {
    const protocol = await this.findOne(id, userId);
    const items = protocol.items ?? [];

    const medicaments = await this.resoudreMedicaments(
      items,
      userId,
      protocol.indication,
    );

    const snapshot = {
      protocolId: protocol.id,
      protocolVersion: protocol.version,
      code: protocol.code ?? null,
      nom: protocol.nom,
      indication: protocol.indication ?? null,
      categorie: protocol.categorie ?? null,
      appliedAt: new Date().toISOString(),
      items: medicaments.map((m, index) => ({
        ordre: index,
        medicamentId: m.medicamentId,
        nom: m.nom,
        forme: m.forme,
        dose: items[index]?.dose ?? null,
        doseUnite: items[index]?.doseUnite ?? null,
        voieAdministration: m.voieAdministration ?? null,
        frequence: m.frequence,
        duree: m.duree ?? null,
        dureeUnite: items[index]?.dureeUnite ?? null,
        quantite: m.quantite ?? null,
        instructions: m.instructions ?? null,
      })),
    };

    const incomplet = medicaments.some(
      (m) => !m.resolved || !m.forme || !m.frequence,
    );

    return {
      protocolId: protocol.id,
      protocolVersion: protocol.version,
      code: protocol.code ?? null,
      nom: protocol.nom,
      indication: protocol.indication ?? null,
      categorie: protocol.categorie ?? null,
      medicaments,
      incomplet,
      snapshot,
    };
  }

  // ========================================
  // Helpers
  // ========================================

  private async construireItems(
    manager: EntityManager,
    protocolId: number,
    items: ProtocolItemDto[],
    userId: number,
  ): Promise<ProtocolItem[]> {
    const result: ProtocolItem[] = [];

    for (let index = 0; index < items.length; index++) {
      const item = items[index]!;
      const label = (item.nom ?? '').trim();
      let medicament: Medicament | null = null;

      if (item.medicamentId) {
        medicament = await manager.findOne(Medicament, {
          where: { id: item.medicamentId, userId, isActive: true },
        });
      }
      if (!medicament && label) {
        medicament = await manager
          .createQueryBuilder(Medicament, 'm')
          .where('m.userId = :userId', { userId })
          .andWhere('m.isActive = true')
          .andWhere('(m.nom ILIKE :label OR m.dci ILIKE :label)', {
            label: `%${label}%`,
          })
          .getOne();
      }

      if (!medicament && !label) {
        throw new BadRequestException(
          `Ligne ${index + 1} : un médicament (medicamentId ou nom) est requis`,
        );
      }

      result.push(
        this.itemRepo.create({
          protocolId,
          medicamentId: medicament?.id ?? null,
          nomMedicamentSnapshot: medicament?.nom ?? label,
          forme: item.forme ?? medicament?.forme ?? null,
          ordre: item.ordre ?? index,
          dose: item.dose ?? null,
          doseUnite: item.doseUnite ?? null,
          voieAdministration:
            item.voieAdministration ?? medicament?.voieAdministration ?? null,
          frequence: item.frequence,
          duree: item.duree ?? null,
          dureeUnite: item.dureeUnite ?? null,
          quantite: item.quantite ?? null,
          instructions: item.instructions ?? null,
        }),
      );
    }

    return result;
  }

  /**
   * Résout les lignes du protocole vers le catalogue pharmacie de la structure.
   * Une seule requête pour toutes les lignes (pas de N+1).
   */
  private async resoudreMedicaments(
    items: ProtocolItem[],
    userId: number,
    indication: string | null | undefined,
  ): Promise<ProtocoleMedicamentPrefill[]> {
    const noms = Array.from(
      new Set(
        items
          .map((i) => (i.nomMedicamentSnapshot ?? '').trim())
          .filter((n) => n.length > 0),
      ),
    );

    const medicaments: Medicament[] = [];
    if (noms.length > 0) {
      const qb = this.medicamentRepo
        .createQueryBuilder('m')
        .where('m.userId = :userId', { userId })
        .andWhere('m.isActive = true');

      const conditions: string[] = [];
      const params: Record<string, string> = {};
      noms.forEach((nom, index) => {
        conditions.push(`(m.nom ILIKE :n${index} OR m.dci ILIKE :n${index})`);
        params[`n${index}`] = `%${nom}%`;
      });
      qb.andWhere(`(${conditions.join(' OR ')})`, params);

      medicaments.push(...(await qb.take(500).getMany()));
    }

    const parId = new Map<number, Medicament>();
    const parNom = new Map<string, Medicament>();
    const parDci = new Map<string, Medicament>();
    for (const med of medicaments) {
      parId.set(med.id, med);
      if (med.nom) parNom.set(normaliserTexteRecherche(med.nom), med);
      if (med.dci) parDci.set(normaliserTexteRecherche(med.dci), med);
    }

    const resolve = (item: ProtocolItem): Medicament | null => {
      if (item.medicamentId && parId.has(item.medicamentId)) {
        return parId.get(item.medicamentId)!;
      }
      const cle = normaliserTexteRecherche(item.nomMedicamentSnapshot);
      return parNom.get(cle) ?? parDci.get(cle) ?? null;
    };

    return items.map((item) => {
      const med = resolve(item);
      const dosage = item.dose
        ? [item.dose, item.doseUnite].filter(Boolean).join(' ')
        : med?.dosage;
      const duree = item.duree
        ? [item.duree, item.dureeUnite].filter(Boolean).join(' ')
        : undefined;

      return {
        medicamentId: med?.id ?? null,
        nom: med?.nom ?? item.nomMedicamentSnapshot,
        dci: med?.dci,
        forme: item.forme ?? med?.forme ?? '',
        dosage: dosage ?? undefined,
        frequence: item.frequence ?? '',
        duree,
        voieAdministration:
          item.voieAdministration ?? med?.voieAdministration ?? undefined,
        indication: indication ?? undefined,
        quantite: item.quantite ?? undefined,
        instructions: item.instructions ?? undefined,
        resolved: med != null,
      };
    });
  }

  private dedupliquer(
    rows: TreatmentProtocol[],
    structureId: number,
  ): TreatmentProtocol[] {
    const merged = new Map<string, TreatmentProtocol>();
    for (const item of rows) {
      const key = (item.code || item.nom || String(item.id)).toLowerCase();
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
