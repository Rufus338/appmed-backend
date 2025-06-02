// src/consultation/consultation.controller.ts
import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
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
} from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';

import { ConsultationService } from './consultation.service';
import { IAService } from '../ia/ia.service';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { ValiderConsultationDto } from './dto/valider-consultation.dto';
import { GetConsultationsDto } from './dto/get-consultations.dto';
import { OrdonnanceResponseDto } from '../ordonnance/dto/ordonnance-response.dto';

import { StaffGuard } from '../staff/staff.guard';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { StaffRole } from '../staff/staff.entity';

@ApiTags('Consultations')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('consultations')
export class ConsultationController {
  constructor(
    private readonly consultationService: ConsultationService,
    private readonly iaService: IAService,
  ) {}

  @Post(':patientId')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Créer une consultation' })
  async createConsultation(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Body() createDto: CreateConsultationDto,
    @GetStaff('userId') userId: number,
  ) {
    return this.consultationService.createWithHistory(createDto, userId);
  }

  @Get()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({
    summary: 'Lister mes consultations (pagination, recherche, filtres)',
  })
  async getMyConsultations(
    @GetStaff('userId') userId: number,
    @Query() query: GetConsultationsDto,
  ) {
    return this.consultationService.findByUserPaginated(userId, query);
  }

  @Get('export.csv')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Exporter les consultations au format CSV' })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Terme de recherche',
  })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async exportCsv(
    @GetStaff('userId') userId: number,
    @Query() query: GetConsultationsDto,
    @Res() res: Response,
  ) {
    const csvBuffer = await this.consultationService.exportCsv(
      userId,
      query.search,
      query.startDate,
      query.endDate,
    );
    res
      .type('text/csv')
      .set('Content-Disposition', 'attachment; filename="consultations.csv"')
      .send(csvBuffer);
  }

  // Correction à appliquer (PDF)
  @Get(':id/pdf')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Exporter une consultation en PDF' })
  async exportConsultationPdf(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
    @Res() res: Response,
  ) {
    const pdfBuffer = await this.consultationService.exportPdf(id, userId); // userId ajouté
    res
      .type('application/pdf')
      .set(
        'Content-Disposition',
        `attachment; filename="consultation_${id}.pdf"`,
      )
      .send(pdfBuffer);
  }

  @Get(':id/examens')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: "Lister les examens d'une consultation" })
  async getExamensByConsultation(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
  ) {
    return this.consultationService.getExamensByConsultationId(id, userId);
  }

  @Get(':id/ordonnances')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: "Lister les ordonnances d'une consultation" })
  async getOrdonnancesByConsultation(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
  ): Promise<{ message: string; data: OrdonnanceResponseDto[] }> {
    const { message, data } =
      await this.consultationService.getOrdonnancesByConsultationId(id, userId);
    return {
      message,
      data: plainToInstance(OrdonnanceResponseDto, data, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Post('valider/:id')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Valider une consultation' })
  async validerConsultation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ValiderConsultationDto,
    @GetStaff('userId') userId: number,
  ) {
    return this.consultationService.validerConsultation(id, userId, dto);
  }

  @Post(':id/ia')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Analyser une consultation avec IA' })
  async analyseConsultationIA(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
  ) {
    return this.iaService.analyseConsultationComplete(id, userId);
  }

  @Post()
  async create(@Body() dto: CreateConsultationDto, @GetUser() user) {
    return this.consultationService.createWithHistory(dto, user.id);
  }
}
