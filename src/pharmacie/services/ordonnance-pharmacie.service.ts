import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { LigneOrdonnance, StatutLigneOrdonnance } from '../ligne-ordonnance.entity';

/**
 * OrdonnancePharmacieService — Validation pharmaceutique des ordonnances.
 *
 * Le pharmacien valide ou refuse chaque ligne d'une ordonnance.
 * Une ligne validée peut ensuite être préparée et dispensée.
 */
@Injectable()
export class OrdonnancePharmacieService {
  private readonly logger = new Logger(OrdonnancePharmacieService.name);

  constructor(
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(LigneOrdonnance)
    private readonly ligneRepo: Repository<LigneOrdonnance>,
  ) {}

  async getOrdonnancesEnAttente(userId: number): Promise<Ordonnance[]> {
    const ordonnances = await this.ordonnanceRepo.find({
      where: { userId },
      relations: [
        'consultation',
        'consultation.patient',
        'hospitalization',
        'hospitalization.patient',
        'patient',
        'createdByMembership',
        'createdByMembership.identity',
      ],
      order: { createdAt: 'DESC' },
    });

    // Enrichit chaque ordonnance avec les informations patient (parité Web
    // OrdonnancesPage.getPatientLabel) : le client affiche le nom réel du
    // patient, et non « Patient n°X ».
    return ordonnances.map((o: any) => {
      const patient =
        o?.patient ||
        o?.consultation?.patient ||
        o?.hospitalization?.patient ||
        o?.hospitalisation?.patient ||
        null;

      const patientId = patient?.id ?? o?.patientId ?? null;
      const patientFirstName = patient?.firstName ?? patient?.prenom ?? null;
      const patientLastName = patient?.lastName ?? patient?.nom ?? null;

      let patientFullName: string | null = null;
      const composed = `${patientFirstName || ''} ${patientLastName || ''}`.trim();
      if (composed) {
        patientFullName = composed;
      } else if (patient?.fullName) {
        patientFullName = patient.fullName;
      } else if (patient?.name) {
        patientFullName = patient.name;
      }

      return {
        ...o,
        patientId,
        patientFirstName,
        patientLastName,
        patientFullName,
      } as Ordonnance;
    });
  }

  async getOrdonnanceDetail(id: number, userId: number): Promise<Ordonnance> {
    const ordonnance = await this.ordonnanceRepo.findOne({
      where: { id, userId },
      relations: ['consultation', 'hospitalization', 'createdByMembership'],
    });
    if (!ordonnance) throw new NotFoundException('Ordonnance non trouvée');

    // Charger les lignes structurées (si déjà migrées)
    const lignes = await this.ligneRepo.find({
      where: { ordonnanceId: id },
      relations: ['medicament'],
    });

    (ordonnance as any).lignes = lignes;
    return ordonnance;
  }

  async validerLigne(
    ligneId: number,
    userId: number,
    commentaire?: string,
  ): Promise<LigneOrdonnance> {
    const ligne = await this.ligneRepo.findOne({
      where: { id: ligneId },
      relations: ['ordonnance', 'medicament'],
    });
    if (!ligne) throw new NotFoundException('Ligne d\'ordonnance non trouvée');

    if (ligne.ordonnance.userId !== userId) {
      throw new NotFoundException('Ordonnance non trouvée');
    }

    ligne.statut = StatutLigneOrdonnance.VALIDEE;
    ligne.commentaireValidation = commentaire || undefined;
    const saved = await this.ligneRepo.save(ligne);

    this.logger.log(
      `Ligne ordonnance #${ligneId} validée — médicament: ${ligne.medicament?.nom || ligne.nomMedicament}`,
    );
    return saved;
  }

  async refuserLigne(
    ligneId: number,
    userId: number,
    commentaire: string,
  ): Promise<LigneOrdonnance> {
    const ligne = await this.ligneRepo.findOne({
      where: { id: ligneId },
      relations: ['ordonnance'],
    });
    if (!ligne) throw new NotFoundException('Ligne d\'ordonnance non trouvée');
    if (!commentaire) throw new Error('Un commentaire est requis pour refuser une ligne');

    if (ligne.ordonnance.userId !== userId) {
      throw new NotFoundException('Ordonnance non trouvée');
    }

    ligne.statut = StatutLigneOrdonnance.REFUSEE;
    ligne.commentaireValidation = commentaire;
    const saved = await this.ligneRepo.save(ligne);

    this.logger.log(
      `Ligne ordonnance #${ligneId} refusée — motif: ${commentaire}`,
    );
    return saved;
  }
}
