import {
  Controller,
  Post,
  Get,
  Param,
  Delete,
  Body,
  UseGuards,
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
import { StaffGuard } from '../staff/staff.guard';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { Staff, StaffRole } from '../staff/staff.entity';
import { DossierMedicalResponseDto } from './dto/dossier-medical-response.dto';
import { plainToInstance } from 'class-transformer';
import { Response } from 'express';

@ApiTags('Dossiers Médicaux')
@ApiBearerAuth('JWT')
@Controller('dossiers-medicaux')
@UseGuards(StaffGuard)
export class DossierMedicalController {
  constructor(private readonly dossierService: DossierMedicalService) {}

  @Post()
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Créer un nouveau dossier médical' })
  @ApiResponse({ type: DossierMedicalResponseDto })
  async create(
    @Body() dto: CreateDossierMedicalDto,
    @GetStaff() staff: Staff,
  ) {
    const dossier = await this.dossierService.create(dto, staff.user.id);
    return plainToInstance(DossierMedicalResponseDto, dossier, {
      excludeExtraneousValues: true,
    });
  }

  @Get('patient/:id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({
    summary: 'Lister les dossiers médicaux d\'un patient (paginés)',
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
    @GetStaff() staff: Staff,
  ) {
    const result = await this.dossierService.findByPatient(
      patientId,
      staff.user.id,
      query
    );
    return {
      ...result,
      data: plainToInstance(DossierMedicalResponseDto, result.items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Get()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Lister tous les dossiers médicaux accessibles par le staff (paginés)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  @ApiResponse({ type: DossierMedicalResponseDto, isArray: true })
  async findAllByUser(
    @Query() query: GetDossiersDto,
    @GetStaff() staff: Staff,
  ) {
    const result = await this.dossierService.findAllByUser(staff.user.id, query);
    return {
      ...result,
      data: plainToInstance(DossierMedicalResponseDto, result.items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Get('export')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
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
    @GetStaff() staff: Staff,
  ) {
    const file = await this.dossierService.exportDossiers(
      staff.user.id,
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
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Archiver un dossier médical' })
  @ApiParam({ name: 'id', description: 'ID du dossier médical' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff() staff: Staff,
  ) {
    return this.dossierService.remove(id, staff.user.id);
  }
}
