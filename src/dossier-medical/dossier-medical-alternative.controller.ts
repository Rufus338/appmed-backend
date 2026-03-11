import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { DossierMedicalService } from './dossier-medical.service';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { DOSSIER_READ_ROLES } from '../staff/permissions/role-groups';

@ApiTags('Dossiers Médicaux (Alternative)')
@ApiBearerAuth('JWT')
@Controller('dossier-medical')
@UseStaffGuards()
export class DossierMedicalAlternativeController {
  constructor(
    private readonly dossierService: DossierMedicalService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  @Get()
  @RequiredRoles(...DOSSIER_READ_ROLES)
  @ApiOperation({
    summary: 'Route alternative pour lister les dossiers médicaux',
  })
  async findAll(@GetMembership() membership: StaffMembership) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    // Rediriger vers la méthode principale
    return this.dossierService.findAllByUser(userId, {
      page: 1,
      limit: 10,
      sort: 'DESC',
    });
  }

  private async getUserIdFromStructureId(structureId: string): Promise<number> {
    const user = await this.userRepository.findOne({
      where: { publicId: structureId },
    });
    if (!user) {
      throw new Error(`User not found for structureId: ${structureId}`);
    }
    return user.id;
  }
}
