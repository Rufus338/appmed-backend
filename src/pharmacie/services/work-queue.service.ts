import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Dispensation, StatutDispensation } from '../dispensation.entity';
import { AlerteStock } from '../alerte-stock.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';

/**
 * WorkQueueService — Agrège les données pour la File de Travail du pharmacien.
 *
 * Répond à la question : « Quelle est la prochaine action ? »
 * Regroupe en un seul appel API tout ce dont le pharmacien a besoin.
 */
@Injectable()
export class WorkQueueService {
  private readonly logger = new Logger(WorkQueueService.name);

  constructor(
    @InjectRepository(Dispensation)
    private readonly dispensationRepo: Repository<Dispensation>,
    @InjectRepository(AlerteStock)
    private readonly alerteRepo: Repository<AlerteStock>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
  ) {}

  async getWorkQueue(userId: number): Promise<{
    aFaire: any[];
    alertes: number;
    ordonnancesEnAttente: number;
    terminesAujourdhui: any[];
  }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Ordonnances récentes (à valider par le pharmacien)
    const ordonnances = await this.ordonnanceRepo.find({
      where: { userId },
      relations: ['consultation'],
      order: { createdAt: 'DESC' },
      take: 20,
    });

    // Préparations en attente de dispensation
    const preparations = await this.dispensationRepo.find({
      where: { userId, statut: StatutDispensation.EN_ATTENTE },
      relations: ['patient'],
      order: { dateDispensation: 'ASC' },
      take: 20,
    });

    // Alertes non acquittées
    const alertes = await this.alerteRepo.count({
      where: { userId, acquittee: false },
    });

    // Terminés aujourd'hui
    const termines = await this.dispensationRepo.find({
      where: { userId, statut: StatutDispensation.COMPLETE },
      relations: ['patient'],
      order: { dateDispensation: 'DESC' },
      take: 20,
    });

    // Construire la réponse structurée pour le WorkQueue
    const aFaire = [
      ...ordonnances.map((o) => ({
        id: o.id,
        type: 'ordonnance',
        patient: (o as any).consultation?.patient?.nom || `Patient #${(o as any).consultation?.patientId || '?'}`,
        prescripteur: (o as any).createdByMembership?.identity?.nom || 'Médecin',
        medicaments: (o.medicaments || []).map((m: any) => ({
          nom: m.nom,
          dosage: m.dosage,
          frequence: m.frequence,
          quantite: 1,
        })),
        date: o.createdAt,
        statut: 'EN_ATTENTE',
      })),
      ...preparations.map((p) => ({
        id: p.id,
        type: 'preparation',
        patient: (p as any).patient?.nom || `Patient #${p.patientId}`,
        medicaments: [],
        date: p.dateDispensation,
        statut: p.statut,
      })),
    ];

    return {
      aFaire,
      alertes,
      ordonnancesEnAttente: ordonnances.length,
      terminesAujourdhui: termines.map((t) => ({
        id: t.id,
        type: 'Dispensation',
        description: `Patient #${t.patientId}`,
        heure: t.dateDispensation?.toISOString().substring(11, 16) || '--:--',
        par: (t as any).dispensateurMembership?.identity?.nom || 'Pharmacien',
      })),
    };
  }
}
