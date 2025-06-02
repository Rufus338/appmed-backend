import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Res,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { OrdonnanceService } from './ordonnance.service';
import { CreateOrdonnanceDto } from './dto/create-ordonnance.dto';
import { UpdateOrdonnanceDto } from './dto/update-ordonnance.dto';
import { StaffGuard } from '../staff/staff.guard';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { StaffRole } from '../staff/staff.entity';

@ApiTags('Ordonnances')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('ordonnances')
export class OrdonnanceController {
  constructor(private readonly ordonnanceService: OrdonnanceService) {}

  @Get('consultation/:id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: "Lister les ordonnances d'une consultation" })
  async getByConsultation(
    @Param('id', ParseIntPipe) consultationId: number,
    @GetStaff('userId') userId: number,
  ) {
    return this.ordonnanceService.getOrdonnancesByConsultationId(
      consultationId,
      userId,
    );
  }

  @Get('consultation/:id/export.csv')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({
    summary: "Exporter les ordonnances d'une consultation (CSV)",
  })
  async exportCsv(
    @Param('id', ParseIntPipe) consultationId: number,
    @GetStaff('userId') userId: number,
    @Res() res: Response,
  ) {
    const buffer = await this.ordonnanceService.exportCsvByConsultation(
      consultationId,
      userId,
    );
    res
      .type('text/csv')
      .set(
        'Content-Disposition',
        'attachment; filename="ordonnances_consultation_' +
          consultationId +
          '.csv"',
      )
      .send(buffer);
  }

  @Get('consultation/:id/export.pdf')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({
    summary: "Exporter les ordonnances d'une consultation (PDF)",
  })
  async exportPdf(
    @Param('id', ParseIntPipe) consultationId: number,
    @GetStaff('userId') userId: number,
    @Res() res: Response,
  ) {
    const buffer = await this.ordonnanceService.exportPdfByConsultation(
      consultationId,
      userId,
    );
    res
      .type('application/pdf')
      .set(
        'Content-Disposition',
        'attachment; filename="ordonnances_consultation_' +
          consultationId +
          '.pdf"',
      )
      .send(buffer);
  }

  @Post()
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Créer une nouvelle ordonnance' })
  @ApiBody({ type: CreateOrdonnanceDto })
  async create(
    @Body() createDto: CreateOrdonnanceDto,
    @GetStaff('userId') userId: number,
  ) {
    return this.ordonnanceService.create(createDto, userId);
  }

  @Patch(':id')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Mettre à jour une ordonnance' })
  @ApiBody({ type: UpdateOrdonnanceDto })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateOrdonnanceDto,
    @GetStaff('userId') userId: number,
  ) {
    return this.ordonnanceService.update(id, updateDto, userId);
  }

  @Delete(':id')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Supprimer une ordonnance' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
  ) {
    await this.ordonnanceService.remove(id, userId);
    return { message: 'Ordonnance supprimée avec succès' };
  }
}
