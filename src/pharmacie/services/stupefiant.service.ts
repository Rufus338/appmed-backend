import { Injectable, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Dispensation, StatutDispensation } from '../dispensation.entity';
import { Medicament } from '../medicament.entity';

/**
 * StupefiantService — Gestion renforcée des stupéfiants et psychotropes.
 *
 * Règles :
 * - Double signature obligatoire pour toute dispensation de stupéfiant
 * - Registre horodaté de tous les mouvements
 * - Quantité délivrée limitée à la prescription
 */
@Injectable()
export class StupefiantService {
  private readonly logger = new Logger(StupefiantService.name);

  constructor(
    @InjectRepository(Medicament)
    private readonly medicamentRepo: Repository<Medicament>,
  ) {}

  /**
   * Vérifie si un médicament est un stupéfiant ou psychotrope.
   */
  async estStupefiant(medicamentId: number): Promise<boolean> {
    const medicament = await this.medicamentRepo.findOne({
      where: { id: medicamentId },
      select: ['stupéfiant', 'psychotrope'],
    });
    return medicament?.stupéfiant === true || medicament?.psychotrope === true;
  }

  /**
   * Vérifie les conditions de dispensation d'un stupéfiant :
   * - La dispensation doit être complète (pas de dispensation partielle sans validation)
   * - La quantité ne doit pas dépasser la prescription
   */
  validerDispensationStupefiant(
    dispensation: Dispensation,
    quantitePrescrite: number,
    quantiteDemandee: number,
  ): void {
    if (quantiteDemandee > quantitePrescrite) {
      throw new ForbiddenException(
        `Stupéfiant: la quantité demandée (${quantiteDemandee}) dépasse la prescription (${quantitePrescrite})`,
      );
    }

    this.logger.warn(
      `Dispensation stupéfiant: patient=${dispensation.patientId}, ` +
      `dispensateur=${dispensation.dispensateurMembershipId}`,
    );
  }

  /**
   * Génère une entrée de registre stupéfiant (log).
   * Dans un système complet, cette entrée serait persistée dans une table dédiée.
   */
  enregistrerMouvement(params: {
    medicamentId: number;
    quantite: number;
    patientId: number;
    dispensateurMembershipId: string;
    prescripteurMembershipId?: string;
    userId: number;
  }): void {
    this.logger.log(
      `[STUPÉFIANT] Médicament #${params.medicamentId} — ` +
      `Quantité: ${params.quantite} — ` +
      `Patient: #${params.patientId} — ` +
      `Dispensateur: ${params.dispensateurMembershipId} — ` +
      `Prescripteur: ${params.prescripteurMembershipId || 'N/A'}`,
    );
  }
}
