import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EncounterContextSnapshot } from '../entities/encounter-context-snapshot.entity';

@Injectable()
export class EncounterContextSnapshotService {
  constructor(
    @InjectRepository(EncounterContextSnapshot)
    private readonly snapshotRepository: Repository<EncounterContextSnapshot>,
  ) {}

  async createSnapshot(
    payload: Partial<EncounterContextSnapshot>,
  ): Promise<EncounterContextSnapshot> {
    const snapshot = this.snapshotRepository.create({
      ...payload,
      generatedAt: payload.generatedAt ?? new Date(),
    });

    return this.snapshotRepository.save(snapshot);
  }

  async findLatestByEncounter(
    encounterType: EncounterContextSnapshot['encounterType'],
    encounterId: number,
  ): Promise<EncounterContextSnapshot | null> {
    return this.snapshotRepository.findOne({
      where: {
        encounterType,
        encounterId,
      },
      order: {
        generatedAt: 'DESC',
        id: 'DESC',
      },
    });
  }
}
