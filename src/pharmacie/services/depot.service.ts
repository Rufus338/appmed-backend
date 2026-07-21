import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Depot } from '../depot.entity';
import { CreateDepotDto } from '../dto/create-depot.dto';

/**
 * DepotService — Gestion des dépôts de stockage.
 *
 * Un dépôt est un lieu physique où sont stockés les médicaments.
 * Chaque structure (hôpital) peut avoir plusieurs dépôts.
 */
@Injectable()
export class DepotService {
  private readonly logger = new Logger(DepotService.name);

  constructor(
    @InjectRepository(Depot)
    private readonly depotRepo: Repository<Depot>,
  ) {}

  async createDepot(dto: CreateDepotDto, userId: number): Promise<Depot> {
    const depot = this.depotRepo.create({
      nom: dto.nom,
      code: dto.code.toUpperCase(),
      emplacement: dto.emplacement,
      isActive: dto.isActive ?? true,
      user: { id: userId } as any,
      userId,
    });

    const saved = await this.depotRepo.save(depot);
    this.logger.log(`Dépôt créé: ${saved.nom} (${saved.code})`);
    return saved;
  }

  async getDepots(userId: number): Promise<Depot[]> {
    return this.depotRepo.find({
      where: { userId },
      order: { nom: 'ASC' },
    });
  }

  async getDepot(id: number, userId: number): Promise<Depot> {
    const depot = await this.depotRepo.findOne({ where: { id, userId } });
    if (!depot) throw new NotFoundException('Dépôt non trouvé');
    return depot;
  }

  async getDepotParDefaut(userId: number): Promise<Depot> {
    let depot = await this.depotRepo.findOne({
      where: { userId, isActive: true },
      order: { id: 'ASC' },
    });

    if (!depot) {
      depot = await this.createDepot(
        { nom: 'Pharmacie Centrale', code: 'PH-CENTRALE' },
        userId,
      );
    }

    return depot;
  }
}
