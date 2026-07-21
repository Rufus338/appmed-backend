import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Dispensation } from '../dispensation.entity';
import { LigneDispensation } from '../ligne-dispensation.entity';
import { LigneFacture, TypeLigneFacture } from '../../facturation/ligne-facture.entity';
import { Facture, StatutFacture, TypeFacture } from '../../facturation/facture.entity';
import { Patient } from '../../patient/patient.entity';

/**
 * FacturationPharmacieService — Génération automatique des lignes de facture.
 *
 * À chaque dispensation complétée, crée automatiquement :
 * - Une facture (si aucune facture PHARMACIE ouverte pour ce patient)
 * - Une LigneFacture pour chaque ligne de dispensation
 */
@Injectable()
export class FacturationPharmacieService {
  private readonly logger = new Logger(FacturationPharmacieService.name);

  constructor(
    @InjectRepository(Facture)
    private readonly factureRepo: Repository<Facture>,
    @InjectRepository(LigneFacture)
    private readonly ligneFactureRepo: Repository<LigneFacture>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
  ) {}

  /**
   * Facture une dispensation complétée.
   * Appelé après dispenser() dans PharmacieService.
   */
  async facturerDispensation(
    dispensation: Dispensation,
    lignes: LigneDispensation[],
  ): Promise<void> {
    const patient = await this.patientRepo.findOne({
      where: { id: dispensation.patientId },
    });
    if (!patient) {
      this.logger.warn(`Patient #${dispensation.patientId} non trouvé, facturation ignorée`);
      return;
    }

    // Trouver ou créer une facture PHARMACIE pour ce patient
    let facture = await this.factureRepo.findOne({
      where: {
        patientId: dispensation.patientId,
        userId: dispensation.userId,
        statut: StatutFacture.BROUILLON,
        type: TypeFacture.PHARMACIE,
      },
    });

    if (!facture) {
      const numero = await this.genererNumeroFacture(dispensation.userId);
      facture = this.factureRepo.create({
        patientId: dispensation.patientId,
        userId: dispensation.userId,
        numeroFacture: numero,
        dateFacture: new Date(),
        type: TypeFacture.PHARMACIE,
        statut: StatutFacture.BROUILLON,
        montantHT: 0,
        montantTVA: 0,
        montantTTC: 0,
        montantNet: 0,
        montantPaye: 0,
        user: { id: dispensation.userId } as any,
        patient: { id: dispensation.patientId } as any,
      });
      facture = await this.factureRepo.save(facture);
    }

    // Créer une ligne de facture par ligne de dispensation
    for (const ligne of lignes) {
      const prix = ligne.prixUnitaire || 0;
      const montantHT = prix * ligne.quantiteDispensée;

      const ligneFacture = this.ligneFactureRepo.create({
        facture,
        factureId: facture.id,
        type: TypeLigneFacture.MEDICAMENT,
        description: `Dispensation #${dispensation.id} — Médicament #${ligne.medicamentId}`,
        dispensation,
        dispensationId: dispensation.id,
        quantite: ligne.quantiteDispensée,
        prixUnitaire: prix,
        tauxTVA: 0,
        montantHT,
        montantTVA: 0,
        montantTTC: montantHT,
      });
      await this.ligneFactureRepo.save(ligneFacture);
    }

    this.logger.log(
      `Facturation: dispensation #${dispensation.id} → facture #${facture.numeroFacture} (${lignes.length} lignes)`,
    );
  }

  private async genererNumeroFacture(userId: number): Promise<string> {
    const count = await this.factureRepo.count({ where: { userId } });
    return `PHAR-${userId}-${String(count + 1).padStart(6, '0')}`;
  }
}
