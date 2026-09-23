import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CatalogueActe, CategorieActe } from './catalogue-acte.entity';

/**
 * Catalogue des actes médico-chirurgicaux (Bloc & Interventions).
 * - Catalogue global (userId = null) pré-chargé avec des actes par défaut.
 * - Une structure peut personnaliser le prix d'un acte (userId = structure).
 * - La facturation résout le prix via `resoudreActe(code, structureId)`.
 */
@Injectable()
export class CatalogueActeService implements OnModuleInit {
  private readonly logger = new Logger(CatalogueActeService.name);

  constructor(
    @InjectRepository(CatalogueActe)
    private readonly catalogueRepo: Repository<CatalogueActe>,
  ) {}

  async onModuleInit(): Promise<void> {
    // ✅ ROBUSTESSE: une erreur DB transitoire au démarrage (Neon/PgBouncer,
    // coupure de connexion) ne doit PAS bloquer le bootstrap de l'application.
    try {
      await this.seedCatalogue();
    } catch (error) {
      this.logger.error(
        `Initialisation du catalogue impossible (non bloquant): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /** Insère les actes par défaut si le catalogue global est vide. */
  async seedCatalogue(): Promise<void> {
    const count = await this.catalogueRepo
      .createQueryBuilder('c')
      .where('c.userId IS NULL')
      .getCount();
    if (count > 0) {
      this.logger.log(
        `Catalogue des actes déjà initialisé (${count} actes globaux).`,
      );
      return;
    }

    const defaults: Array<Partial<CatalogueActe>> = [
      // ============ CHIRURGIE ============
      { code: 'APPENDICECTOMIE', nom: 'Appendicectomie', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 250000, dureeEstimee: 60, preparation: 'Bilan pré-op, jeûne 8h', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'HERNIE_INGUINALE', nom: 'Cure de hernie inguinale', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 300000, dureeEstimee: 90, preparation: 'Bilan pré-op, jeûne 8h', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'HERNIE_OMBILICALE', nom: 'Cure de hernie ombilicale', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 220000, dureeEstimee: 60, preparation: 'Bilan pré-op, jeûne 8h', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'CHOLECYSTECTOMIE', nom: 'Cholécystectomie', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 450000, dureeEstimee: 120, preparation: 'Bilan pré-op complet, jeûne 8h', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'LAPAROTOMIE', nom: 'Laparotomie exploratrice', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 400000, dureeEstimee: 120, preparation: 'Bilan pré-op complet', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'HEMORROIDECTOMIE', nom: 'Hémorroïdectomie', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 180000, dureeEstimee: 45, preparation: 'Préparation colique', typeAnesthesie: 'Rachianesthésie', blocOperatoire: true },
      { code: 'EXERESE_KYSTE', nom: 'Exérèse de kyste', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 120000, dureeEstimee: 45, preparation: 'Aucune', typeAnesthesie: 'Locale', blocOperatoire: false },
      { code: 'EXERESE_LIPOME', nom: 'Exérèse de lipome', categorie: CategorieActe.CHIRURGIE, type: 'ACTE_CHIRURGICAL', prix: 100000, dureeEstimee: 30, preparation: 'Aucune', typeAnesthesie: 'Locale', blocOperatoire: false },

      // ============ OBSTETRIQUE ============
      { code: 'AVB', nom: 'Accouchement par voie basse (AVB)', categorie: CategorieActe.OBSTETRIQUE, type: 'ACCOUCHEMENT', prix: 200000, dureeEstimee: 60, preparation: 'Surveillance du travail', typeAnesthesie: 'Péridurale possible', blocOperatoire: false },
      { code: 'CESARIENNE', nom: 'Césarienne', categorie: CategorieActe.OBSTETRIQUE, type: 'ACCOUCHEMENT', prix: 400000, dureeEstimee: 60, preparation: 'Bilan pré-op, jeûne 6h', typeAnesthesie: 'Rachianesthésie', blocOperatoire: true },
      { code: 'CESARIENNE_ITERATIVE', nom: 'Césarienne itérative', categorie: CategorieActe.OBSTETRIQUE, type: 'ACCOUCHEMENT', prix: 450000, dureeEstimee: 75, preparation: 'Bilan pré-op complet', typeAnesthesie: 'Rachianesthésie', blocOperatoire: true },
      { code: 'CURETAGE', nom: 'Curetage utérin', categorie: CategorieActe.OBSTETRIQUE, type: 'ACTE_OBSTETRIQUE', prix: 150000, dureeEstimee: 30, preparation: 'Aucune', typeAnesthesie: 'Rachianesthésie', blocOperatoire: false },
      { code: 'EPISIOTOMIE', nom: 'Épisiotomie', categorie: CategorieActe.OBSTETRIQUE, type: 'ACTE_OBSTETRIQUE', prix: 50000, dureeEstimee: 15, preparation: 'Aucune', typeAnesthesie: 'Locale', blocOperatoire: false },
      { code: 'DELIVRANCE_ARTIFICIELLE', nom: 'Délivrance artificielle', categorie: CategorieActe.OBSTETRIQUE, type: 'ACTE_OBSTETRIQUE', prix: 60000, dureeEstimee: 20, preparation: 'Aucune', typeAnesthesie: 'Analgésie', blocOperatoire: false },
      { code: 'REVISION_UTERINE', nom: 'Révision utérine', categorie: CategorieActe.OBSTETRIQUE, type: 'ACTE_OBSTETRIQUE', prix: 70000, dureeEstimee: 20, preparation: 'Aucune', typeAnesthesie: 'Analgésie', blocOperatoire: false },
      { code: 'VENTOUSE', nom: 'Extraction par ventouse', categorie: CategorieActe.OBSTETRIQUE, type: 'ACCOUCHEMENT', prix: 120000, dureeEstimee: 30, preparation: 'Aucune', typeAnesthesie: 'Analgésie', blocOperatoire: false },
      { code: 'FORCEPS', nom: 'Extraction par forceps', categorie: CategorieActe.OBSTETRIQUE, type: 'ACCOUCHEMENT', prix: 150000, dureeEstimee: 30, preparation: 'Aucune', typeAnesthesie: 'Analgésie', blocOperatoire: false },

      // ============ GYNECOLOGIE ============
      { code: 'HYSTERECTOMIE', nom: 'Hystérectomie', categorie: CategorieActe.GYNECOLOGIE, type: 'ACTE_GYNECOLOGIQUE', prix: 600000, dureeEstimee: 150, preparation: 'Bilan pré-op complet', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'MYOMECTOMIE', nom: 'Myomectomie', categorie: CategorieActe.GYNECOLOGIE, type: 'ACTE_GYNECOLOGIQUE', prix: 550000, dureeEstimee: 120, preparation: 'Bilan pré-op complet', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'KYSTE_OVAIRE', nom: 'Kystectomie ovarienne', categorie: CategorieActe.GYNECOLOGIE, type: 'ACTE_GYNECOLOGIQUE', prix: 350000, dureeEstimee: 90, preparation: 'Bilan pré-op', typeAnesthesie: 'Générale', blocOperatoire: true },
      { code: 'COLPOSCOPIE', nom: 'Colposcopie + biopsie', categorie: CategorieActe.GYNECOLOGIE, type: 'ACTE_GYNECOLOGIQUE', prix: 80000, dureeEstimee: 30, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },
      { code: 'POSE_DIU', nom: 'Pose de dispositif intra-utérin (DIU)', categorie: CategorieActe.GYNECOLOGIE, type: 'ACTE_GYNECOLOGIQUE', prix: 30000, dureeEstimee: 15, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },

      // ============ NEONATOLOGIE ============
      { code: 'APGAR', nom: 'Évaluation Apgar (1-5-10 min)', categorie: CategorieActe.NEONATOLOGIE, type: 'ACTE_NEONATAL', prix: 20000, dureeEstimee: 10, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },
      { code: 'EXAMEN_NOUVEAU_NE', nom: 'Examen complet du nouveau-né', categorie: CategorieActe.NEONATOLOGIE, type: 'ACTE_NEONATAL', prix: 50000, dureeEstimee: 30, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },
      { code: 'REANIMATION_NEONATALE', nom: 'Réanimation néonatale', categorie: CategorieActe.NEONATOLOGIE, type: 'ACTE_NEONATAL', prix: 80000, dureeEstimee: 60, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },
      { code: 'PHOTOTHERAPIE', nom: 'Photothérapie (ictère néonatal)', categorie: CategorieActe.NEONATOLOGIE, type: 'ACTE_NEONATAL', prix: 60000, dureeEstimee: 120, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },
      { code: 'SOINS_CORDON', nom: 'Soins du cordon ombilical', categorie: CategorieActe.NEONATOLOGIE, type: 'ACTE_NEONATAL', prix: 15000, dureeEstimee: 10, preparation: 'Aucune', typeAnesthesie: 'Aucune', blocOperatoire: false },

      // ============ MECANIQUE ============
      { code: 'REDUCTION_FRACTURE', nom: 'Réduction de fracture', categorie: CategorieActe.MECANIQUE, type: 'ACTE_MECANIQUE', prix: 100000, dureeEstimee: 45, preparation: 'Radiographie pré-op', typeAnesthesie: 'Locale', blocOperatoire: false },
      { code: 'REDUCTION_LUXATION', nom: 'Réduction de luxation', categorie: CategorieActe.MECANIQUE, type: 'ACTE_MECANIQUE', prix: 80000, dureeEstimee: 30, preparation: 'Radiographie', typeAnesthesie: 'Analgésie', blocOperatoire: false },
      { code: 'PLATRE', nom: 'Confection de plâtre', categorie: CategorieActe.MECANIQUE, type: 'ACTE_MECANIQUE', prix: 40000, dureeEstimee: 30, preparation: 'Radiographie', typeAnesthesie: 'Aucune', blocOperatoire: false },
      { code: 'SUTURE', nom: 'Suture de plaie', categorie: CategorieActe.MECANIQUE, type: 'ACTE_MECANIQUE', prix: 30000, dureeEstimee: 20, preparation: 'Aucune', typeAnesthesie: 'Locale', blocOperatoire: false },
      { code: 'DRAINAGE_ABCES', nom: 'Drainage d’abcès', categorie: CategorieActe.MECANIQUE, type: 'ACTE_MECANIQUE', prix: 40000, dureeEstimee: 20, preparation: 'Aucune', typeAnesthesie: 'Locale', blocOperatoire: false },
      { code: 'PONCTION', nom: 'Ponction (pleurale, ascite, articulaire)', categorie: CategorieActe.MECANIQUE, type: 'ACTE_MECANIQUE', prix: 50000, dureeEstimee: 20, preparation: 'Aucune', typeAnesthesie: 'Locale', blocOperatoire: false },
    ];

    const items = defaults.map((d) =>
      this.catalogueRepo.create({ ...d, disponible: true, isActive: true }),
    );
    await this.catalogueRepo.save(items);
    this.logger.log(
      `✅ Catalogue des actes initialisé : ${items.length} actes par défaut.`,
    );
  }

  /** Liste le catalogue (global + personnalisé structure). */
  async findAll(structureId?: number): Promise<CatalogueActe[]> {
    if (structureId) {
      const all = await this.catalogueRepo.find({
        where: { isActive: true },
        order: { categorie: 'ASC', nom: 'ASC' },
      });
      // Fusion : les entrées spécifiques structure remplacent les globales.
      const merged = new Map<string, CatalogueActe>();
      for (const item of all) {
        const key = item.code;
        const existing = merged.get(key);
        if (!existing) {
          merged.set(key, item);
        } else if (item.userId === structureId) {
          merged.set(key, item);
        }
      }
      return Array.from(merged.values());
    }
    return this.catalogueRepo.find({
      where: { isActive: true },
      order: { categorie: 'ASC', nom: 'ASC' },
    });
  }

  /**
   * Résout le prix d'un acte par code pour la facturation.
   * 1. Entrée spécifique à la structure
   * 2. Entrée globale (userId = null)
   */
  async resoudreActe(code: string, structureId?: number): Promise<CatalogueActe | null> {
    const codeUpper = (code || '').toUpperCase().trim();
    if (!codeUpper) return null;

    if (structureId) {
      const specific = await this.catalogueRepo.findOne({
        where: { code: codeUpper, userId: structureId, isActive: true },
      });
      if (specific) return specific;
    }
    const global = await this.catalogueRepo
      .createQueryBuilder('c')
      .where('c.code = :code', { code: codeUpper })
      .andWhere('c.userId IS NULL')
      .andWhere('c.isActive = true')
      .getOne();
    return global ?? null;
  }

  /** Résolution avec fallback par catégorie/type (prix moyen). */
  async resoudreParCategorie(
    categorie: CategorieActe | string,
    structureId?: number,
  ): Promise<CatalogueActe | null> {
    const items = await this.findAll(structureId);
    const cat = String(categorie || '').toUpperCase();
    const matches = items.filter((i) => i.categorie === cat);
    if (matches.length === 0) return null;
    return matches[0] ?? null;
  }

  async add(dto: any): Promise<CatalogueActe> {
    const code = String(dto.code || '').toUpperCase().trim();
    if (!code) throw new BadRequestException('Le code est requis');
    if (!dto.nom) throw new BadRequestException('Le nom est requis');

    const exists = await this.catalogueRepo.findOne({ where: { code } });
    if (exists) {
      throw new BadRequestException(`Le code ${code} existe déjà dans le catalogue`);
    }

    const item = this.catalogueRepo.create({
      code,
      nom: dto.nom,
      categorie: dto.categorie || CategorieActe.CHIRURGIE,
      type: dto.type || 'ACTE_CHIRURGICAL',
      prix: dto.prix || 0,
      dureeEstimee: dto.dureeEstimee,
      preparation: dto.preparation,
      typeAnesthesie: dto.typeAnesthesie,
      notes: dto.notes,
      blocOperatoire: dto.blocOperatoire ?? true,
      disponible: dto.disponible ?? true,
      isActive: true,
    });
    return this.catalogueRepo.save(item);
  }

  async update(id: number, dto: any): Promise<CatalogueActe> {
    const item = await this.catalogueRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Acte du catalogue non trouvé');

    if (dto.prix !== undefined) item.prix = dto.prix;
    if (dto.nom !== undefined) item.nom = dto.nom;
    if (dto.categorie !== undefined) item.categorie = dto.categorie;
    if (dto.type !== undefined) item.type = dto.type;
    if (dto.dureeEstimee !== undefined) item.dureeEstimee = dto.dureeEstimee;
    if (dto.preparation !== undefined) item.preparation = dto.preparation;
    if (dto.typeAnesthesie !== undefined) item.typeAnesthesie = dto.typeAnesthesie;
    if (dto.notes !== undefined) item.notes = dto.notes;
    if (dto.blocOperatoire !== undefined) item.blocOperatoire = dto.blocOperatoire;
    if (dto.disponible !== undefined) item.disponible = dto.disponible;
    if (dto.isActive !== undefined) item.isActive = dto.isActive;
    return this.catalogueRepo.save(item);
  }

  async remove(id: number): Promise<{ message: string }> {
    const item = await this.catalogueRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Acte du catalogue non trouvé');
    await this.catalogueRepo.remove(item);
    return { message: 'Acte retiré du catalogue.' };
  }
}
