import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompteFinancier, StatutCompteFinancier } from './compte-financier.entity';
import { Facture } from './facture.entity';
import { Paiement } from './paiement.entity';
import { Caution } from './caution.entity';

@Injectable()
export class CompteFinancierService {
  private readonly logger = new Logger(CompteFinancierService.name);

  constructor(
    @InjectRepository(CompteFinancier)
    private compteRepo: Repository<CompteFinancier>,
    @InjectRepository(Facture)
    private factureRepo: Repository<Facture>,
    @InjectRepository(Paiement)
    private paiementRepo: Repository<Paiement>,
    @InjectRepository(Caution)
    private cautionRepo: Repository<Caution>,
  ) {}

  /**
   * Creer ou recuperer le compte financier d'un patient
   */
  async getOrCreateCompte(userId: number, patientId: number): Promise<CompteFinancier> {
    let compte = await this.compteRepo.findOne({
      where: { userId, patientId },
      relations: ['factures', 'paiements', 'cautions'],
    });

    if (!compte) {
      compte = this.compteRepo.create({
        userId,
        patientId,
        statut: StatutCompteFinancier.ACTIF,
      });
      compte = await this.compteRepo.save(compte);
      this.logger.log(`Compte financier cree pour patient #${patientId}`);
    }

    return this.recalculerCompte(compte.id, userId);
  }

  /**
   * Recuperer le compte avec toutes les donnees
   */
  async getCompte(id: number, userId: number): Promise<CompteFinancier> {
    const compte = await this.compteRepo.findOne({
      where: { id, userId },
      relations: [
        'factures',
        'factures.lignes',
        'factures.paiements',
        'paiements',
        'cautions',
        'cautions.mouvements',
      ],
    });

    if (!compte) {
      throw new NotFoundException('Compte financier non trouve');
    }

    return this.recalculerCompte(id, userId);
  }

  /**
   * Lister les comptes financiers
   */
  async getComptes(
    userId: number,
    options?: { page?: number; limit?: number; statut?: StatutCompteFinancier; search?: string },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const skip = (page - 1) * limit;

    const qb = this.compteRepo
      .createQueryBuilder('cf')
      .leftJoinAndSelect('cf.patient', 'patient')
      .where('cf.userId = :userId', { userId });

    if (options?.statut) {
      qb.andWhere('cf.statut = :statut', { statut: options.statut });
    }

    if (options?.search) {
      qb.andWhere(
        '(patient.firstName ILIKE :search OR patient.lastName ILIKE :search)',
        { search: `%${options.search}%` },
      );
    }

    const [items, total] = await qb
      .orderBy('cf.updatedAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Recalculer la synthese du compte a partir des donnees reelles
   */
  async recalculerCompte(compteId: number, userId: number): Promise<CompteFinancier> {
    const compte = await this.compteRepo.findOne({
      where: { id: compteId, userId },
    });

    if (!compte) {
      throw new NotFoundException('Compte financier non trouve');
    }

    const [factures, paiements, cautions] = await Promise.all([
      this.factureRepo.find({ where: { userId, compteFinancierId: compteId } }),
      this.paiementRepo.find({ where: { userId, compteFinancierId: compteId } }),
      this.cautionRepo.find({ where: { userId, compteFinancierId: compteId } }),
    ]);

    compte.recalculerSynthese(factures, paiements, cautions);
    return this.compteRepo.save(compte);
  }

  /**
   * Lier une facture existante a un compte financier
   */
  async lierFacture(compteId: number, factureId: number, userId: number): Promise<void> {
    const facture = await this.factureRepo.findOne({ where: { id: factureId, userId } });
    if (!facture) throw new NotFoundException('Facture non trouvee');

    facture.compteFinancierId = compteId;
    await this.factureRepo.save(facture);
    await this.recalculerCompte(compteId, userId);
  }

  /**
   * Lier un paiement existant a un compte financier
   */
  async lierPaiement(compteId: number, paiementId: number, userId: number): Promise<void> {
    const paiement = await this.paiementRepo.findOne({ where: { id: paiementId, userId } });
    if (!paiement) throw new NotFoundException('Paiement non trouve');

    paiement.compteFinancierId = compteId;
    await this.paiementRepo.save(paiement);
    await this.recalculerCompte(compteId, userId);
  }
}
