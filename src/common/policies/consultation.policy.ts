// src/common/policies/consultation.policy.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Consultation } from '../../consultation/consultation.entity';

@Injectable()
export class ConsultationPolicy {
  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
  ) {}

  /**
   * Vérifie que l'utilisateur peut accéder à la consultation
   * @throws NotFoundException si aucune consultation trouvée pour cet utilisateur
   */
  async ensureUserCanAccess(
    userId: number,
    consultationId: number,
  ): Promise<void> {
    const count = await this.consultationRepo.count({
      where: { id: consultationId, patient: { user: { id: userId } } },
    });
    if (!count) {
      throw new NotFoundException('Consultation non trouvée ou accès interdit');
    }
  }
}
