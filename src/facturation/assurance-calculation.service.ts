import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Assurance, PriseEnCharge, TypeAssurance } from './assurance.entity';
import { Facture } from './facture.entity';

export interface AssuranceSplitResult {
  montantTotal: number;
  partAssurance: number;
  partPatient: number;
  franchise: number;
  plafondAtteint: boolean;
  details: Array<{
    type: string;
    montant: number;
    couvert: boolean;
  }>;
}

@Injectable()
export class AssuranceCalculationService {
  private readonly logger = new Logger(AssuranceCalculationService.name);

  constructor(
    @InjectRepository(Assurance)
    private assuranceRepo: Repository<Assurance>,
    @InjectRepository(PriseEnCharge)
    private priseEnChargeRepo: Repository<PriseEnCharge>,
  ) {}

  /**
   * Calculer la repartition d'une facture entre assurance et patient
   */
  async calculerRepartition(
    facture: Facture,
    priseEnChargeId?: number,
  ): Promise<AssuranceSplitResult> {
    const montantTotal = Number(facture.montantNet || 0);
    const result: AssuranceSplitResult = {
      montantTotal,
      partAssurance: 0,
      partPatient: montantTotal,
      franchise: 0,
      plafondAtteint: false,
      details: [],
    };

    // Pas d'assurance liee
    if (!facture.assuranceId && !priseEnChargeId) {
      return result;
    }

    let pec: PriseEnCharge | null = null;

    if (priseEnChargeId) {
      pec = await this.priseEnChargeRepo.findOne({
        where: { id: priseEnChargeId, isActive: true },
        relations: ['assurance'],
      });
    } else if (facture.assuranceId) {
      // Chercher la PEC active du patient
      pec = await this.priseEnChargeRepo.findOne({
        where: {
          assuranceId: facture.assuranceId,
          patientId: facture.patientId,
          isActive: true,
        },
        relations: ['assurance'],
      });
    }

    if (!pec || !pec.assurance) {
      return result;
    }

    const assurance = pec.assurance;
    const taux = pec.tauxDerogatoire ?? assurance.tauxPriseEnCharge;

    // GRATUITE → 100% assurance
    if (assurance.type === TypeAssurance.GRATUITE) {
      result.partAssurance = montantTotal;
      result.partPatient = 0;
      result.details.push({ type: 'GRATUITE', montant: montantTotal, couvert: true });
      return result;
    }

    // Verifier le plafond
    const plafond = pec.plafondDerogatoire ?? assurance.plafondAnnuel;
    if (plafond && pec.montantConsomme >= plafond) {
      result.plafondAtteint = true;
      result.details.push({ type: 'PLAFOND_ATTENT', montant: 0, couvert: false });
      return result;
    }

    // Calcul part assurance
    let partAssurance = (montantTotal * taux) / 100;
    let partPatient = montantTotal - partAssurance;

    // Plafond par acte
    const plafondActe = assurance.plafondParActe;
    if (plafondActe && partAssurance > plafondActe) {
      partAssurance = plafondActe;
      partPatient = montantTotal - partAssurance;
    }

    // Plafond annuel restant
    if (plafond) {
      const restant = plafond - pec.montantConsomme;
      if (partAssurance > restant) {
        partAssurance = restant;
        partPatient = montantTotal - partAssurance;
        result.plafondAtteint = true;
      }
    }

    // Franchise
    const franchise = assurance.franchise || 0;
    if (franchise > 0) {
      partPatient += Math.min(partAssurance, franchise);
      partAssurance = Math.max(0, partAssurance - franchise);
      result.franchise = franchise;
    }

    result.partAssurance = Math.round(partAssurance * 100) / 100;
    result.partPatient = Math.round(partPatient * 100) / 100;

    if (partAssurance > 0) {
      result.details.push({
        type: assurance.type,
        montant: partAssurance,
        couvert: true,
      });
    }

    return result;
  }

  /**
   * Enregistrer la consommation d'une prise en charge
   */
  async enregistrerConsommation(pecId: number, montant: number): Promise<PriseEnCharge> {
    const pec = await this.priseEnChargeRepo.findOne({ where: { id: pecId } });
    if (!pec) {
      throw new Error('Prise en charge non trouvee');
    }
    pec.montantConsomme = Number(pec.montantConsomme) + montant;
    return this.priseEnChargeRepo.save(pec);
  }

  /**
   * Lister les prises en charge d'un patient
   */
  async getPrisesEnCharge(patientId: number, userId: number): Promise<PriseEnCharge[]> {
    return this.priseEnChargeRepo.find({
      where: { patientId, userId, isActive: true },
      relations: ['assurance'],
    });
  }

  /**
   * Creer une prise en charge
   */
  async createPriseEnCharge(data: {
    userId: number;
    patientId: number;
    assuranceId: number;
    numeroAdherent?: string;
    tauxDerogatoire?: number;
    plafondDerogatoire?: number;
    dateDebut: Date;
    dateFin?: Date;
  }): Promise<PriseEnCharge> {
    const pec = this.priseEnChargeRepo.create(data);
    return this.priseEnChargeRepo.save(pec);
  }
}
