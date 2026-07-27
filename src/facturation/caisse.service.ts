import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Caisse, StatutCaisse, MouvementCaisse, TypeMouvementCaisse } from './caisse.entity';
import { Paiement, StatutPaiement } from './paiement.entity';

@Injectable()
export class CaisseService {
  private readonly logger = new Logger(CaisseService.name);

  constructor(
    @InjectRepository(Caisse) private caisseRepo: Repository<Caisse>,
    @InjectRepository(MouvementCaisse) private mvtRepo: Repository<MouvementCaisse>,
    @InjectRepository(Paiement) private paiementRepo: Repository<Paiement>,
    private dataSource: DataSource,
  ) {}

  /** Ouvrir la caisse pour la journée */
  async ouvrir(userId: number, membershipId: string, fondInitial: number) {
    const aujourdHui = new Date();
    aujourdHui.setHours(0, 0, 0, 0);

    const existante = await this.caisseRepo.findOne({
      where: { userId, dateOuverture: aujourdHui, statut: StatutCaisse.OUVERTE },
    });
    if (existante) throw new BadRequestException('La caisse est déjà ouverte aujourd\'hui');

    const caisse = this.caisseRepo.create({
      userId,
      dateOuverture: aujourdHui,
      statut: StatutCaisse.OUVERTE,
      fondInitial,
      ouverteParMembershipId: membershipId,
    });
    return this.caisseRepo.save(caisse);
  }

  /** Fermer la caisse */
  async fermer(id: number, userId: number, membershipId: string, soldeReel: number, notes?: string) {
    const caisse = await this.caisseRepo.findOne({ where: { id, userId } });
    if (!caisse) throw new NotFoundException('Caisse non trouvée');
    if (caisse.statut !== StatutCaisse.OUVERTE) throw new BadRequestException('La caisse n\'est pas ouverte');

    // Calculer les recettes du jour
    const debutJournee = new Date(caisse.dateOuverture);
    debutJournee.setHours(0, 0, 0, 0);
    const finJournee = new Date(debutJournee);
    finJournee.setHours(23, 59, 59, 999);

    const paiements = await this.paiementRepo
      .createQueryBuilder('p')
      .where('p.userId = :userId', { userId })
      .andWhere('p.datePaiement >= :debut', { debut: debutJournee })
      .andWhere('p.datePaiement <= :fin', { fin: finJournee })
      .andWhere('p.statut = :statut', { statut: StatutPaiement.VALIDE })
      .getMany();

    const totalRecettes = paiements.reduce((sum, p) => sum + Number(p.montant), 0);

    caisse.totalRecettes = totalRecettes;
    caisse.soldeTheorique = Number(caisse.fondInitial) + totalRecettes;
    caisse.soldeReel = soldeReel;
    caisse.ecart = soldeReel - caisse.soldeTheorique;
    caisse.statut = StatutCaisse.FERMEE;
    caisse.dateFermeture = new Date();
    caisse.fermeeParMembershipId = membershipId;
    caisse.notesFermeture = notes;

    return this.caisseRepo.save(caisse);
  }

  /** Lister les caisses */
  async lister(userId: number, page = 1, limit = 20) {
    const [items, total] = await this.caisseRepo.findAndCount({
      where: { userId },
      order: { dateOuverture: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /** Détail d'une caisse avec mouvements */
  async detail(id: number, userId: number) {
    const caisse = await this.caisseRepo.findOne({
      where: { id, userId },
      relations: ['mouvements'],
    });
    if (!caisse) throw new NotFoundException('Caisse non trouvée');
    // Ajouter les paiements du jour comme mouvements virtuels
    const debut = new Date(caisse.dateOuverture);
    debut.setHours(0, 0, 0, 0);
    const fin = new Date(debut);
    fin.setHours(23, 59, 59, 999);

    const paiements = await this.paiementRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.facture', 'facture')
      .where('p.userId = :userId', { userId })
      .andWhere('p.datePaiement >= :debut', { debut })
      .andWhere('p.datePaiement <= :fin', { fin })
      .andWhere('p.statut = :statut', { statut: StatutPaiement.VALIDE })
      .orderBy('p.datePaiement', 'DESC')
      .getMany();

    return { ...caisse, paiements };
  }

  /** Caisse du jour (ouverte) */
  async caisseDuJour(userId: number) {
    const aujourdHui = new Date();
    aujourdHui.setHours(0, 0, 0, 0);
    return this.caisseRepo.findOne({
      where: { userId, dateOuverture: aujourdHui },
      relations: ['mouvements'],
    });
  }
}
