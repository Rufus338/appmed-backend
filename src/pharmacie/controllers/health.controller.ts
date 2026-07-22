import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Medicament } from '../medicament.entity';
import { Dispensation } from '../dispensation.entity';
import { AlerteStock } from '../alerte-stock.entity';

@ApiTags('Pharmacie - Health')
@Controller('pharmacie/health')
export class PharmacieHealthController {
  constructor(
    @InjectRepository(Medicament) private readonly medicamentRepo: Repository<Medicament>,
    @InjectRepository(Dispensation) private readonly dispensationRepo: Repository<Dispensation>,
    @InjectRepository(AlerteStock) private readonly alerteRepo: Repository<AlerteStock>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Healthcheck du module Pharmacie' })
  async check() {
    const [medicaments, dispensations, alertes] = await Promise.all([
      this.medicamentRepo.count().catch(() => -1),
      this.dispensationRepo.count().catch(() => -1),
      this.alerteRepo.count().catch(() => -1),
    ]);

    const healthy = medicaments >= 0 && dispensations >= 0 && alertes >= 0;

    return {
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      module: 'pharmacie',
      checks: { medicaments, dispensations, alertes },
    };
  }
}
