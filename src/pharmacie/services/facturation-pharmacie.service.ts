import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Dispensation } from '../dispensation.entity';
import { LigneDispensation } from '../ligne-dispensation.entity';
import { LigneFacture, TypeLigneFacture } from '../../facturation/ligne-facture.entity';
import { Facture, StatutFacture, TypeFacture } from '../../facturation/facture.entity';
import { Patient } from '../../patient/patient.entity';

/**
 * FacturationPharmacieService — Génération automatique des lignes de facture.
 *
 * ✅ Transactionnel : la facture et ses lignes sont créées dans une transaction.
 * ✅ Totaux mis à jour : montantTTC de la facture est incrémenté.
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
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Facture une dispensation complétée.
   * Appelé après dispenser() dans PharmacieService.
   * ✅ Transactionnel : tout ou rien.
   */
  async facturerDispensation(
    dispensation: Dispensation,
    lignes: LigneDispensation[],
  ): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const manager = queryRunner.manager;

      const patient = await manager.findOne(Patient, {
        where: { id: dispensation.patientId },
      });
      if (!patient) {
        this.logger.warn(`Patient #${dispensation.patientId} non trouvé, facturation ignorée`);
        await queryRunner.rollbackTransaction();
        return;
      }

      // Trouver ou créer une facture PHARMACIE pour ce patient
      let facture = await manager.findOne(Facture, {
        where: {
          patientId: dispensation.patientId,
          userId: dispensation.userId,
          statut: StatutFacture.BROUILLON,
          type: TypeFacture.PHARMACIE,
        },
      });

      if (!facture) {
        const numero = await this.genererNumeroFacture(dispensation.userId);
        facture = manager.create(Facture, {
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
        facture = await manager.save(facture);
      }

      let totalTTC = Number(facture.montantTTC) || 0;

      // Créer une ligne de facture par ligne de dispensation
      for (const ligne of lignes) {
        const prix = ligne.prixUnitaire || 0;
        const montantHT = prix * ligne.quantiteDispensée;

        const ligneFacture = manager.create(LigneFacture, {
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
        await manager.save(ligneFacture);
        totalTTC += montantHT;
      }

      // ✅ Mettre à jour les totaux de la facture
      facture.montantHT = totalTTC;
      facture.montantTTC = totalTTC;
      facture.montantNet = totalTTC;
      await manager.save(facture);

      await queryRunner.commitTransaction();

      this.logger.log(
        `Facturation: dispensation #${dispensation.id} → facture #${facture.numeroFacture} (${lignes.length} lignes, ${totalTTC} total)`,
      );
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`Échec facturation dispensation #${dispensation.id}: ${error}`);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async genererNumeroFacture(userId: number): Promise<string> {
    const count = await this.factureRepo.count({ where: { userId } });
    return `PHAR-${userId}-${String(count + 1).padStart(6, '0')}`;
  }
}
