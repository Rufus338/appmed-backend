import {
  Controller,
  Post,
  Get,
  Param,
  Delete,
  Body,
  ParseIntPipe,
  Query,
  Res,
  BadRequestException,
} from '@nestjs/common';
import { DossierMedicalService } from './dossier-medical.service';
import { CreateDossierMedicalDto } from './dto/create-dossier-medical.dto';
import { GetDossiersDto } from './dto/get-dossiers.dto';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { DossierMedicalResponseDto } from './dto/dossier-medical-response.dto';
import { plainToInstance } from 'class-transformer';
import { Response } from 'express';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  DOSSIER_READ_ROLES,
  DOSSIER_WRITE_ROLES,
  ADMIN_ONLY_ROLES,
} from '../staff/permissions/role-groups';

@ApiTags('Dossiers Médicaux')
@ApiBearerAuth('JWT')
@Controller('dossiers-medicaux')
@UseStaffGuards()
export class DossierMedicalController {
  constructor(
    private readonly dossierService: DossierMedicalService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequiredRoles(...DOSSIER_WRITE_ROLES)
  @ApiOperation({ summary: 'Créer un nouveau dossier médical' })
  @ApiResponse({ type: DossierMedicalResponseDto })
  async create(
    @Body() dto: CreateDossierMedicalDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const dossier = await this.dossierService.create(dto, userId);
    return plainToInstance(DossierMedicalResponseDto, dossier, {
      excludeExtraneousValues: true,
    });
  }

  @Get('patient/:id')
  @RequiredRoles(...DOSSIER_READ_ROLES)
  @ApiOperation({
    summary: "Lister les dossiers médicaux d'un patient (paginés)",
  })
  @ApiParam({ name: 'id', description: 'ID du patient' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  @ApiResponse({ type: DossierMedicalResponseDto, isArray: true })
  async findByPatient(
    @Param('id', ParseIntPipe) patientId: number,
    @Query() query: GetDossiersDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.dossierService.findByPatient(
      patientId,
      userId,
      query,
    );
    return {
      ...result,
      data: plainToInstance(DossierMedicalResponseDto, result.items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Get()
  @RequiredRoles(...DOSSIER_READ_ROLES)
  @ApiOperation({
    summary:
      'Lister tous les dossiers médicaux accessibles par le staff (paginés)',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  @ApiResponse({ type: DossierMedicalResponseDto, isArray: true })
  async findAllByUser(
    @Query() query: GetDossiersDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.dossierService.findAllByUser(userId, query);
    return {
      ...result,
      data: plainToInstance(DossierMedicalResponseDto, result.items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Get('export')
  @RequiredRoles(...DOSSIER_READ_ROLES)
  @ApiOperation({ summary: 'Exporter les dossiers médicaux (CSV/PDF)' })
  @ApiQuery({ name: 'format', required: true, enum: ['csv', 'pdf'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  async exportDossiers(
    @Query() query: GetDossiersDto,
    @Query('format') format: 'csv' | 'pdf',
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const file = await this.dossierService.exportDossiers(
      userId,
      query,
      format,
    );

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="dossiers.csv"',
      );
      return res.send(file);
    }

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="dossiers.pdf"',
      );
      return res.send(file);
    }

    throw new BadRequestException(
      'Format non supporté. Choisissez csv ou pdf.',
    );
  }

  @Delete(':id')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: 'Archiver un dossier médical' })
  @ApiParam({ name: 'id', description: 'ID du dossier médical' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.dossierService.remove(id, userId);
  }
}
