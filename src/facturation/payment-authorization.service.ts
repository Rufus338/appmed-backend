import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Facture, StatutFacture } from './facture.entity';
import { PriseEnCharge } from './assurance.entity';
import { AssuranceCalculationService } from './assurance-calculation.service';

export enum AuthorizationStatus {
  AUTHORIZED = 'AUTHORIZED',
  PARTIAL_OK = 'PARTIAL_OK',
  REFUSED = 'REFUSED',
  INSURANCE = 'INSURANCE',
  EMERGENCY = 'EMERGENCY',
  NOT_REQUIRED = 'NOT_REQUIRED',
}

export interface AuthorizationResult {
  status: AuthorizationStatus;
  montantDu: number;
  montantPaye: number;
  montantRestant: number;
  message: string;
  assuranceCovered: boolean;
}

@Injectable()
export class PaymentAuthorizationService {
  private readonly logger = new Logger(PaymentAuthorizationService.name);

  constructor(
    @InjectRepository(Facture)
    private factureRepo: Repository<Facture>,
    @InjectRepository(PriseEnCharge)
    private priseEnChargeRepo: Repository<PriseEnCharge>,
    private readonly assuranceCalc: AssuranceCalculationService,
  ) {}

  /**
   * Verifier si un acte peut etre realise en fonction du statut financier
   *
   * @param patientId - ID du patient
   * @param userId - ID de la structure
   * @param montantEstime - Montant estime de l'acte (optionnel)
   * @param acteType - Type d'acte (pour regles specifiques)
   * @param isUrgence - Si c'est une urgence
   * @returns AuthorizationResult
   */
  async authorize(
    patientId: number,
    userId: number,
    options?: {
      montantEstime?: number;
      acteType?: string;
      isUrgence?: boolean;
      consultationId?: number;
    },
  ): Promise<AuthorizationResult> {
    // Urgence toujours autorisee
    if (options?.isUrgence) {
      return {
        status: AuthorizationStatus.EMERGENCY,
        montantDu: 0,
        montantPaye: 0,
        montantRestant: 0,
        message: 'Urgence medicale - acte autorise sans verification financiere',
        assuranceCovered: false,
      };
    }

    // Verifier les prises en charge actives du patient
    const prisesEnCharge = await this.priseEnChargeRepo.find({
      where: { patientId, userId, isActive: true },
      relations: ['assurance'],
    });

    // Si le patient a une prise en charge active a 100% (gratuite)
    const gratuite = prisesEnCharge.find(
      (p) => p.assurance?.type === 'GRATUITE' && p.peutCouvrir(options?.montantEstime || 0),
    );
    if (gratuite) {
      return {
        status: AuthorizationStatus.INSURANCE,
        montantDu: 0,
        montantPaye: 0,
        montantRestant: 0,
        message: 'Prise en charge gratuite - acte autorise',
        assuranceCovered: true,
      };
    }

    // Verifier si le patient a des avances / cautions suffisantes
    const cautionActive = prisesEnCharge.length > 0; // Simplifie - en prod, verifier le CompteFinancier

    // Chercher les factures impayees
    const facturesImpayees = await this.factureRepo.find({
      where: { patientId, userId, statut: StatutFacture.IMPAYEE },
    });

    const totalImpaye = facturesImpayees.reduce(
      (sum, f) => sum + Number(f.montantRestant || 0),
      0,
    );

    // Si pas de montant estime, on verifie juste les impayes
    if (!options?.montantEstime) {
      if (totalImpaye <= 0) {
        return {
          status: AuthorizationStatus.AUTHORIZED,
          montantDu: 0,
          montantPaye: 0,
          montantRestant: 0,
          message: 'Aucun impaye - acte autorise',
          assuranceCovered: cautionActive,
        };
      }
      return {
        status: AuthorizationStatus.PARTIAL_OK,
        montantDu: totalImpaye,
        montantPaye: 0,
        montantRestant: totalImpaye,
        message: `Impayes de ${totalImpaye} FC - acte autorise sous reserve`,
        assuranceCovered: cautionActive,
      };
    }

    // Avec montant estime
    const montantTotal = totalImpaye + options.montantEstime;

    // Verifier si une prise en charge couvre
    const pecValide = prisesEnCharge.find((p) =>
      p.peutCouvrir(options.montantEstime!),
    );
    if (pecValide) {
      return {
        status: AuthorizationStatus.INSURANCE,
        montantDu: options.montantEstime,
        montantPaye: 0,
        montantRestant: 0,
        message: `Prise en charge par ${pecValide.assurance?.nom} - acte autorise`,
        assuranceCovered: true,
      };
    }

    // Si le patient a deja paye des actes similaires (consultation precedente)
    // ou a une avance > montant estime
    const factureExistante = options.consultationId
      ? await this.factureRepo.findOne({
          where: { consultationId: options.consultationId, userId },
        })
      : null;

    if (factureExistante) {
      if (Number(factureExistante.montantRestant) <= 0) {
        return {
          status: AuthorizationStatus.AUTHORIZED,
          montantDu: 0,
          montantPaye: Number(factureExistante.montantPaye),
          montantRestant: 0,
          message: 'Facture deja payee - acte autorise',
          assuranceCovered: false,
        };
      }
      if (Number(factureExistante.montantPaye) > 0) {
        return {
          status: AuthorizationStatus.PARTIAL_OK,
          montantDu: Number(factureExistante.montantNet),
          montantPaye: Number(factureExistante.montantPaye),
          montantRestant: Number(factureExistante.montantRestant),
          message: 'Paiement partiel - acte autorise sous reserve',
          assuranceCovered: false,
        };
      }
    }

    // Par defaut, refuse
    return {
      status: montantTotal > 50000 ? AuthorizationStatus.REFUSED : AuthorizationStatus.AUTHORIZED,
      montantDu: montantTotal,
      montantPaye: 0,
      montantRestant: montantTotal,
      message: montantTotal > 50000
        ? `Impaye de ${montantTotal} FC - paiement requis avant realisation`
        : 'Montant faible - acte autorise',
      assuranceCovered: false,
    };
  }

  /**
   * Verifier rapidement si un examen peut etre realise
   * Utilise par le module Laboratoire/Imagerie
   */
  async verifierExamen(
    patientId: number,
    userId: number,
    codeExamen: string,
    isUrgence?: boolean,
  ): Promise<AuthorizationResult> {
    return this.authorize(patientId, userId, {
      montantEstime: 0,
      acteType: codeExamen,
      isUrgence,
    });
  }

  /**
   * Verifier rapidement si une dispensation peut etre effectuee
   * Utilise par le module Pharmacie
   */
  async verifierDispensation(
    patientId: number,
    userId: number,
    montantEstime: number,
  ): Promise<AuthorizationResult> {
    return this.authorize(patientId, userId, {
      montantEstime,
      acteType: 'DISPENSATION',
    });
  }
}
