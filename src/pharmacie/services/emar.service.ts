import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { EmarAdministration, StatutAdministration } from '../emar-administration.entity';
import { Dispensation, StatutDispensation } from '../dispensation.entity';

@Injectable()
export class EmarService {
  private readonly logger = new Logger(EmarService.name);

  constructor(
    @InjectRepository(EmarAdministration) private readonly emarRepo: Repository<EmarAdministration>,
    @InjectRepository(Dispensation) private readonly dispensationRepo: Repository<Dispensation>,
  ) {}

  async planifierAdministration(dispensationId: number, userId: number, date: Date): Promise<EmarAdministration> {
    const d = await this.dispensationRepo.findOne({ where: { id: dispensationId, userId } });
    if (!d) throw new NotFoundException('Dispensation non trouvée');

    const emar = this.emarRepo.create({ dispensationId, userId, dateAdministration: date, statut: StatutAdministration.PLANIFIEE, quantiteAdministree: 1, user: { id: userId } as any });
    return this.emarRepo.save(emar);
  }

  async administrer(id: number, userId: number, membershipId: string, commentaire?: string): Promise<EmarAdministration> {
    const emar = await this.emarRepo.findOne({ where: { id, userId } });
    if (!emar) throw new NotFoundException('Administration non trouvée');

    emar.statut = StatutAdministration.ADMINISTREE;
    emar.dateAdministration = new Date();
    emar.administreParMembershipId = membershipId;
    if (commentaire) emar.commentaire = commentaire;
    return this.emarRepo.save(emar);
  }

  async refuser(id: number, userId: number, motif: string): Promise<EmarAdministration> {
    const emar = await this.emarRepo.findOne({ where: { id, userId } });
    if (!emar) throw new NotFoundException('Administration non trouvée');
    emar.statut = StatutAdministration.REFUSEE;
    emar.commentaire = motif;
    return this.emarRepo.save(emar);
  }

  async getPlanification(userId: number, date?: Date) {
    const d = date || new Date();
    d.setHours(0, 0, 0, 0);
    const fin = new Date(d); fin.setHours(23, 59, 59);
    return this.emarRepo.find({ where: { userId, dateAdministration: Between(d, fin) }, relations: ['dispensation'], order: { dateAdministration: 'ASC' } });
  }
}
