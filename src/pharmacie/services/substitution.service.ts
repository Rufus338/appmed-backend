import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SubstitutionMedicament,
  TypeSubstitution,
} from '../substitution.entity';
import { CreateSubstitutionDto } from '../dto/create-substitution.dto';

/**
 * SubstitutionService — Gestion des équivalences thérapeutiques.
 *
 * Permet de définir des règles de substitution (générique, équivalent, alternatif)
 * et de les consulter lors d'une rupture de stock.
 */
@Injectable()
export class SubstitutionService {
  private readonly logger = new Logger(SubstitutionService.name);

  constructor(
    @InjectRepository(SubstitutionMedicament)
    private readonly substitutionRepo: Repository<SubstitutionMedicament>,
  ) {}

  async creerRegle(
    dto: CreateSubstitutionDto,
    userId: number,
  ): Promise<SubstitutionMedicament> {
    const regle = this.substitutionRepo.create({
      medicamentSourceId: dto.medicamentSourceId,
      medicamentCibleId: dto.medicamentCibleId,
      type: dto.type || TypeSubstitution.GENERIQUE,
      priorite: dto.priorite ?? 1,
      user: { id: userId } as any,
      userId,
    });

    const saved = await this.substitutionRepo.save(regle);
    this.logger.log(
      `Règle de substitution créée: #${dto.medicamentSourceId} → #${dto.medicamentCibleId} (${saved.type})`,
    );
    return saved;
  }

  async getEquivalents(
    medicamentId: number,
    userId: number,
  ): Promise<SubstitutionMedicament[]> {
    return this.substitutionRepo.find({
      where: { medicamentSourceId: medicamentId, userId },
      relations: ['medicamentCible'],
      order: { priorite: 'ASC' },
    });
  }

  async supprimerRegle(id: number, userId: number): Promise<void> {
    const regle = await this.substitutionRepo.findOne({
      where: { id, userId },
    });
    if (regle) {
      await this.substitutionRepo.remove(regle);
      this.logger.log(`Règle de substitution #${id} supprimée`);
    }
  }
}
