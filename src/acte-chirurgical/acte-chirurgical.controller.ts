import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { CreateActeChirurgicalDto } from './dto/create-acte-chirurgical.dto';
import { UpdateActeChirurgicalDto } from './dto/update-acte-chirurgical.dto';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { StaffGuard } from '../staff/staff.guard';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { StaffRole } from '../staff/staff.entity';

@ApiTags('Actes chirurgicaux')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('actes-chirurgicaux')
export class ActeChirurgicalController {
  constructor(private readonly service: ActeChirurgicalService) {}

  @Post()
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Créer un acte chirurgical' })
  create(@Body() dto: CreateActeChirurgicalDto, @GetStaff() staff: any) {
    return this.service.create(dto, staff);
  }

  @Get()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Lister tous les actes chirurgicaux' })
  findAll(@GetStaff() staff: any, @Query('patientId') patientId?: number) {
    return this.service.findAll(staff, patientId);
  }

  @Get(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Récupérer un acte chirurgical' })
  findOne(@Param('id', ParseIntPipe) id: number, @GetStaff() staff: any) {
    return this.service.findOne(id, staff);
  }

  @Patch(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Modifier un acte chirurgical' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateActeChirurgicalDto,
    @GetStaff() staff: any,
  ) {
    return this.service.update(id, dto, staff);
  }

  @Delete(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Supprimer un acte chirurgical' })
  remove(@Param('id', ParseIntPipe) id: number, @GetStaff() staff: any) {
    return this.service.remove(id, staff);
  }

  @Patch(':id/valider')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({
    summary:
      'Valider un acte chirurgical et l\'injecter dans le dossier médical',
  })
  valider(@Param('id', ParseIntPipe) id: number, @GetStaff() staff: any) {
    return this.service.validerActe(id, staff);
  }
}
