import { Injectable, NotFoundException, BadRequestException, Logger, Optional, Inject, forwardRef } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Dispensation, StatutDispensation } from '../dispensation.entity';
import { LigneDispensation } from '../ligne-dispensation.entity';
import { Stock } from '../stock.entity';
import { CreateDispensationDto } from '../dto/create-dispensation.dto';
import { DispenserDto } from '../dto/dispenser.dto';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { Patient, PatientStatus } from '../../patient/patient.entity';
import { FacturationService } from '../../facturation/facturation.service';

@Injectable()
export class DispensationService {
  private readonly logger = new Logger(DispensationService.name);

  constructor(
    @InjectRepository(Dispensation) private readonly dispensationRepo: Repository<Dispensation>,
    @InjectRepository(LigneDispensation) private readonly ligneRepo: Repository<LigneDispensation>,
    @InjectRepository(Stock) private readonly stockRepo: Repository<Stock>,
    @InjectRepository(Ordonnance) private readonly ordonnanceRepo: Repository<Ordonnance>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @Optional()
    @Inject(forwardRef(() => FacturationService))
    private readonly facturationService?: FacturationService,
  ) {}

  async create(dto: CreateDispensationDto, userId: number, membershipId: string): Promise<Dispensation> {
    let lignes: LigneDispensation[] = [];

    if (dto.ordonnanceId) {
      const ordo = await this.ordonnanceRepo.createQueryBuilder('o')
        .leftJoinAndSelect('o.consultation', 'c').leftJoinAndSelect('o.hospitalization', 'h')
        .where('o.id = :id', { id: dto.ordonnanceId })
        // ✅ SÉCURITÉ: l'ordonnance doit appartenir à la structure de l'appelant.
        .andWhere('o.userId = :userId', { userId })
        .getOne();
      if (!ordo) throw new NotFoundException('Ordonnance non trouvée');

      lignes = (ordo.medicaments || []).map((m: any) =>
        this.ligneRepo.create({ medicamentId: m.medicamentId || m.id, quantitePrescrite: m.quantite || 1, quantiteDispensée: 0, quantiteEnAttente: 0, posologie: m.posologie, duree: m.duree }));
    } else {
      lignes = (dto.lignes || []).map(l =>
        this.ligneRepo.create({ medicamentId: l.medicamentId, quantitePrescrite: l.quantitePrescrite, quantiteDispensée: 0, quantiteEnAttente: 0, posologie: l.posologie, duree: l.duree }));
    }

    // ✅ SÉCURITÉ: un patientId fourni doit appartenir à la structure de l'appelant.
    if (dto.patientId) {
      const ownedPatient = await this.patientRepo.findOne({
        where: { id: dto.patientId, user: { id: userId } },
      });
      if (!ownedPatient) {
        throw new NotFoundException('Patient non trouvé ou accès refusé');
      }
    }

    const d = this.dispensationRepo.create({
      patientId: dto.patientId, ordonnanceId: dto.ordonnanceId, consultationId: dto.consultationId,
      hospitalizationId: dto.hospitalizationId, userId, dateDispensation: new Date(),
      statut: StatutDispensation.EN_ATTENTE, notes: dto.notes, lignes,
      nomClient: dto.nomClient, telephoneClient: dto.telephoneClient,
    });
    const saved = await this.dispensationRepo.save(d);

    // ✅ Client externe : auto-créer un patient minimal
    let effectivePatientId = saved.patientId;
    if (!effectivePatientId && dto.nomClient) {
      try {
        const extPatient = new Patient();
        extPatient.firstName = dto.nomClient;
        extPatient.lastName = 'Externe';
        extPatient.dateOfBirth = new Date('1900-01-01');
        extPatient.phone = dto.telephoneClient;
        extPatient.user = { id: userId } as any;
        extPatient.status = PatientStatus.ACTIVE;
        const savedPatient = await this.patientRepo.save(extPatient);
        effectivePatientId = savedPatient.id;
        saved.patientId = effectivePatientId;
        await this.dispensationRepo.update(saved.id, { patientId: effectivePatientId });
        this.logger.log(`Patient externe créé #${effectivePatientId} pour ${dto.nomClient}`);
      } catch (err: any) {
        this.logger.error(`Erreur création patient externe: ${err.message}`);
      }
    }

    // ✅ Facturation automatique
    if (this.facturationService) {
      try {
        await this.facturationService.genererFactureDispensation(
          saved.id,
          userId,
          membershipId,
          saved.consultationId || dto.consultationId,
          saved.hospitalizationId || dto.hospitalizationId,
        );
        this.logger.log(`Facture générée pour dispensation #${saved.id}`);
      } catch (billingErr: any) {
        this.logger.error(`Erreur facturation dispensation #${saved.id}: ${billingErr.message}`);
      }
    }

    return saved;
  }

  async dispenser(id: number, dto: DispenserDto, userId: number, membershipId: string): Promise<Dispensation> {
    return this.dataSource.transaction(async (manager) => {
      const d = await manager.findOne(Dispensation, { where: { id, userId }, relations: ['lignes', 'lignes.medicament', 'patient'] });
      if (!d) throw new NotFoundException('Dispensation non trouvée');
      if (d.statut === StatutDispensation.COMPLETE) throw new BadRequestException('Déjà dispensée');

      for (const ligne of d.lignes || []) {
        const qteDto = (dto.lignes || []).find(ld => ld.ligneDispensationId === ligne.id);
        const qteADispenser = qteDto?.quantiteDispensée || 0;
        if (qteADispenser <= 0) continue;

        const qteRestante = ligne.quantitePrescrite - (ligne.quantiteDispensée || 0);
        if (qteADispenser > qteRestante) throw new BadRequestException(`Quantité dépasse le reste pour la ligne #${ligne.id}`);

        ligne.quantiteDispensée = (ligne.quantiteDispensée || 0) + qteADispenser;
        ligne.quantiteEnAttente = ligne.quantitePrescrite - ligne.quantiteDispensée;
        await manager.save(ligne);

        const stock = await manager.findOne(Stock, { where: { medicamentId: ligne.medicamentId, userId } });
        if (stock) { stock.quantiteDisponible = Math.max(0, stock.quantiteDisponible - qteADispenser); await manager.save(stock); }
      }

      const allComplete = (d.lignes || []).every(l => (l.quantiteDispensée || 0) >= l.quantitePrescrite);
      const anyDone = (d.lignes || []).some(l => (l.quantiteDispensée || 0) > 0);
      d.statut = allComplete ? StatutDispensation.COMPLETE : anyDone ? StatutDispensation.PARTIELLE : StatutDispensation.EN_ATTENTE;
      d.dispensateurMembershipId = membershipId;
      await manager.save(d);
      this.logger.log(`Dispensation #${id} : ${d.statut}`);
      return d;
    });
  }

  async findAll(userId: number, filters?: any, page = 1, limit = 10) {
    const where: any = { userId };
    if (filters?.patientId) where.patientId = filters.patientId;
    if (filters?.statut) where.statut = filters.statut;
    const [items, total] = await this.dispensationRepo.findAndCount({ where, relations: ['patient'], skip: (page - 1) * limit, take: limit, order: { dateDispensation: 'DESC' } });
    return { items, total, page, limit };
  }

  async findOne(id: number, userId: number): Promise<Dispensation> {
    const d = await this.dispensationRepo.findOne({ where: { id, userId }, relations: ['patient', 'lignes', 'lignes.medicament'] });
    if (!d) throw new NotFoundException('Dispensation non trouvée');
    return d;
  }
}
