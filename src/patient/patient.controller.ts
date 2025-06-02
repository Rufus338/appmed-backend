import {
  Controller,
  Post,
  Get,
  Param,
  Patch,
  Delete,
  Body,
  UseGuards,
  Query,
  ParseIntPipe,
  UseInterceptors,
} from '@nestjs/common';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import { PatientService } from './patient.service';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { GetPatientsDto } from './dto/get-patients.dto';
import { TransferPatientDto } from './dto/transfer-patient.dto';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiParam,
  ApiBody,
  ApiResponse,
} from '@nestjs/swagger';
import { StaffGuard } from '../staff/staff.guard';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { Staff, StaffRole } from '../staff/staff.entity';
import { PatientResponseDto } from './dto/patient-response.dto';

@ApiTags('Patients')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('patients')
export class PatientController {
  constructor(private readonly patientService: PatientService) {}

  @Post()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Créer un patient' })
  @ApiBody({ type: CreatePatientDto, description: 'Payload de création patient' })
  @ApiResponse({ status: 201, type: PatientResponseDto, description: 'Patient créé' })
  async create(
    @GetStaff() staff: Staff,
    @Body() dto: CreatePatientDto,
  ) {
    try {
      return await this.patientService.create(dto, staff);
    } catch (error) {
      console.error('Error creating patient:', error);
      throw error;
    }
  }

  @Get()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  @UseInterceptors(CacheInterceptor)
  @CacheKey('all_patients_paginated')
  @CacheTTL(300)
  @ApiOperation({
    summary: 'Lister les patients avec pagination, tri et recherche',
    description: 'Retourne une liste paginée de patients avec recherche par nom/prénom/sexe et tri.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1, description: 'Page courante (défaut: 1)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10, description: 'Nb résultats/page (défaut: 10)' })
  @ApiQuery({ name: 'search', required: false, type: String, example: 'Jean', description: 'Recherche sur nom/prénom/sexe' })
  @ApiQuery({ name: 'sort', required: false, type: String, example: 'DESC', description: 'Ordre de tri: ASC/DESC' })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        message: 'Paginated list of patients',
        total: 53,
        page: 1,
        limit: 10,
        data: [
          {
            id: 15,
            lastName: 'Mutombo',
            firstName: 'Jean',
            // ...autres champs
          },
        ],
      },
    },
  })
  async findAll(
    @GetStaff() staff: Staff,
    @Query() query: GetPatientsDto,
  ) {
    try {
      const page = Number(query.page) > 0 ? Number(query.page) : 1;
      const limit = Number(query.limit) > 0 ? Number(query.limit) : 10;
      const sort = (query.sort?.toUpperCase() === 'ASC') ? 'ASC' : 'DESC';

      return await this.patientService.findAllPaginated(
        staff.user.id,
        page,
        limit,
        query.search,
        sort,
      );
    } catch (error) {
      console.error('Error listing patients:', error);
      throw error;
    }
  }

  @Get(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Détail d\'un patient' })
  @ApiParam({ name: 'id', required: true, type: Number, description: 'ID du patient' })
  @ApiResponse({
    status: 200,
    type: PatientResponseDto,
    description: 'Détail du patient',
  })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff() staff: Staff,
  ) {
    try {
      return await this.patientService.findOne(id, staff.user.id);
    } catch (error) {
      console.error('Error fetching patient details:', error);
      throw error;
    }
  }

  @Patch(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Modifier un patient' })
  @ApiParam({ name: 'id', required: true, type: Number, description: 'ID du patient à modifier' })
  @ApiBody({ type: UpdatePatientDto, description: 'Payload de modification' })
  @ApiResponse({
    status: 200,
    type: PatientResponseDto,
    description: 'Patient modifié',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePatientDto,
    @GetStaff() staff: Staff,
  ) {
    try {
      return await this.patientService.update(id, dto, staff);
    } catch (error) {
      console.error('Error updating patient:', error);
      throw error;
    }
  }

  @Delete(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Archiver un patient' })
  @ApiParam({ name: 'id', required: true, type: Number, description: 'ID du patient à archiver' })
  @ApiResponse({ status: 200, description: 'Patient archivé' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff() staff: Staff,
  ) {
    try {
      return await this.patientService.remove(id, staff.user.id);
    } catch (error) {
      console.error('Error archiving patient:', error);
      throw error;
    }
  }

  @Patch(':id/transfer')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Transférer un patient et tout son historique' })
  @ApiParam({ name: 'id', required: true, type: Number, description: 'ID du patient à transférer' })
  @ApiBody({
    type: TransferPatientDto,
    description: 'Exemple de payload de transfert',
    examples: {
      simple: {
        value: {
          targetUserId: 17,
          message: 'Transfert pour suivi spécialisé',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        message: 'Patient et historique transférés avec succès',
        data: {
          oldPatientId: 1,
          newPatientId: 25,
          fromUserId: 2,
          toUserId: 17,
        },
      },
    },
    description: 'Patient transféré avec tout son historique médical.',
  })
  async transferPatient(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff() staff: Staff,
    @Body() dto: TransferPatientDto,
  ) {
    try {
      return await this.patientService.transferPatientWithHistory(id, staff, dto);
    } catch (error) {
      console.error('Error transferring patient:', error);
      throw error;
    }
  }
}
