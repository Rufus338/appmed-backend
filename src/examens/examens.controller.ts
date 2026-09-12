import { UseGuards } from '@nestjs/common';
import { AllowRolesOrCapabilities } from '../staff/decorators/allow-roles-or-capabilities.decorator';
import { RolesOrCapabilitiesGuard } from '../staff/guards/roles-or-capabilities.guard';
import { Capability } from '../staff/entities/membership-capability.entity';
import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Param,
  Body,
  Req,
  Res,
  Query,
  ParseIntPipe,
  BadRequestException,
  UseInterceptors,
  UploadedFiles,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import * as crypto from 'crypto';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiConsumes,
} from '@nestjs/swagger';
import { ExamenService } from './examens.service';
import { IAService } from '../ia/ia.service';
import { CreateExamenDto } from './dto/create-examen.dto';
import { UpdateExamenDto } from './dto/update-examen.dto';
import { ValiderExamenDto } from './dto/valider-examen.dto';
import { GetExamensDto } from './dto/get-examens.dto';
import { ExportExamensDto } from './dto/export-examens.dto';
import { ExamensResponseDto } from './dto/examen-response.dto';
import { plainToInstance } from 'class-transformer';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { ExamenType } from './examens.entity';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { UpdateExamenResultatsDto } from './dto/update-examen-resultats.dto';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  EXAM_CREATE_ROLES,
  EXAM_READ_ROLES,
  EXAM_UPDATE_ROLES,
  EXAM_DELETE_ROLES,
  EXAM_CATALOG_MANAGE_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CatalogueExamen } from './catalogue-examen.entity';

@ApiTags('Examens')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('examens')
export class ExamensController {
  private readonly logger = new Logger(ExamensController.name);

  constructor(
    private readonly examenService: ExamenService,
    private readonly iaService: IAService,
    private readonly legacyService: LegacyCompatibilityService,
    @InjectRepository(CatalogueExamen)
    private readonly catalogueRepo: Repository<CatalogueExamen>,
  ) {}

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...EXAM_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer un examen pour une consultation' })
  async createExamen(
    @Body() dto: CreateExamenDto,
    @GetMembership() membership: StaffMembership,
  ) {
    // ✅ SÉCURITÉ: Ne plus avaler les erreurs en 200 OK (fuite d'info + masquage d'erreurs)
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const examen = await this.examenService.create(dto, membership, userId);
    return plainToInstance(ExamensResponseDto, examen, {
      excludeExtraneousValues: true,
    });
  }

  @Post('follow-up/:followUpId')
  @RequireDepartmentScope()
  @RequiredRoles(...EXAM_CREATE_ROLES)
  @ApiOperation({ summary: "Créer un examen pour un suivi d'hospitalisation" })
  @ApiParam({
    name: 'followUpId',
    description: "ID du suivi d'hospitalisation",
  })
  async createExamenForFollowUp(
    @Param('followUpId', ParseIntPipe) followUpId: number,
    @Body() dto: CreateExamenDto,
    @GetMembership() membership: StaffMembership,
  ) {
    // ✅ SÉCURITÉ: Ne plus avaler les erreurs en 200 OK
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const examen = await this.examenService.createForFollowUp(
      dto,
      followUpId,
      membership,
      userId,
    );
    return plainToInstance(ExamensResponseDto, examen, {
      excludeExtraneousValues: true,
    });
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...EXAM_UPDATE_ROLES)
  @ApiOperation({ summary: 'Mettre à jour un examen' })
  async updateExamen(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExamenDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const updated = await this.examenService.update(
      id,
      membership,
      userId,
      dto,
    );
    return plainToInstance(ExamensResponseDto, updated, {
      excludeExtraneousValues: true,
    });
  }

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({
    summary: 'Lister mes examens (pagination cursor-based + filtres)',
  })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'Cursor pour pagination cursor-based',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'nature', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  async getMyExamens(
    @Query() query: GetExamensDto & { cursor?: string },
    @GetMembership() membership: StaffMembership,
  ) {
    // ✅ Utiliser findAllPaginated optimisé avec cursor-based pagination
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.examenService.findAllPaginated(
      userId,
      query,
      membership,
    );
    return result;
  }

  @Get('stats')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: 'Statistiques des examens (CA, top examens, période)' })
  @ApiQuery({ name: 'startDate', required: false, description: 'Date début (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, description: 'Date fin (YYYY-MM-DD)' })
  async getStats(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @GetMembership() membership?: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership!.structureId,
    );
    return this.examenService.getStats(userId, startDate, endDate, membership);
  }

  @Get('export')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: 'Exporter les examens (CSV ou PDF ou XLSX)' })
  async exportExamens(
    @Query() query: ExportExamensDto,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      const format = String(query.format || 'csv').toLowerCase();
      if (!['csv', 'pdf', 'xlsx'].includes(format)) {
        throw new BadRequestException(
          'Format non supporté. Choisissez csv, pdf ou xlsx.',
        );
      }

      const file = await this.examenService.exportExamens(
        userId,
        query as GetExamensDto,
        format as any,
        membership,
      );

      // Set headers based on format
      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="examens.csv"',
        );
      } else if (format === 'pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="examens.pdf"',
        );
      } else if (format === 'xlsx') {
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="examens.xlsx"',
        );
      }

      // ✅ PHASE 4: Export security headers — prevent caching of PHI exports
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Length', file.length.toString());
      res.end(file);
    } catch (err) {
      if (!res.headersSent) {
        const status = (err as any)?.status || 500;
        const message = (err as any)?.message || 'Erreur export examens';
        res.status(status).json({ statusCode: status, message });
      } else {
        // Si les headers sont déjà envoyés, on ne peut rien faire
        this.logger.error(
          'Export error after headers sent:',
          err instanceof Error ? err.stack : err,
        );
      }
    }
  }

  @Get('patient/:id')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: "Lister les examens d'un patient (pagination)" })
  @ApiParam({ name: 'id', description: 'ID du patient' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'nature', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  async getByPatient(
    @Param('id', ParseIntPipe) patientId: number,
    @Query() query: GetExamensDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.examenService.findByPatient(
      patientId,
      userId,
      query,
      membership,
    );
    return {
      ...result,
      items: plainToInstance(ExamensResponseDto, result.items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Get('follow-up/:followUpId')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: "Lister les examens d'un suivi d'hospitalisation" })
  @ApiParam({ name: 'followUpId', description: "ID du suivi d'hospitalisation" })
  async getByFollowUp(
    @Param('followUpId', ParseIntPipe) followUpId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const examens = await this.examenService.findByFollowUpId(
      followUpId,
      userId,
      membership,
    );
    return plainToInstance(ExamensResponseDto, examens, {
      excludeExtraneousValues: true,
    });
  }

  @Get('referential')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer le référentiel partagé des types et natures d'examens",
  })
  getExamenReferential(@Req() req: Request, @Res() res: Response) {
    const data = this.examenService.getExamenReferential();
    const payload = JSON.stringify(data);
    const etag = `"${crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16)}"`;

    // ✅ PHASE 5: ETag / 304 Not Modified support — avoid re-downloading static referential
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, max-age=300, must-revalidate');
    res.setHeader('Vary', 'Accept-Encoding');

    const clientEtag = req.headers['if-none-match'];
    if (clientEtag === etag) {
      return res.status(304).end();
    }

    res.setHeader('Content-Type', 'application/json');
    return res.status(200).send(payload);
  }

  @Get('catalogue')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer le catalogue des examens (avec prix, disponibilité)' })
  async getCatalogue() {
    return this.catalogueRepo.find({ where: { isActive: true }, order: { categorie: 'ASC', nom: 'ASC' } });
  }

  @Patch('catalogue/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: EXAM_CATALOG_MANAGE_ROLES,
    capabilities: [
      Capability.CATALOG_WRITE_LAB,
      Capability.CATALOG_WRITE_IMAGING,
      Capability.PRICE_WRITE_LAB,
      Capability.PRICE_WRITE_IMAGING,
    ],
  })
  @ApiOperation({ summary: 'Mettre à jour un examen du catalogue (prix, disponibilité, etc.)' })
  async updateCatalogue(@Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    const item = await this.catalogueRepo.findOne({ where: { id } });
    if (!item) throw new BadRequestException('Examen du catalogue non trouvé');
    if (dto.prix !== undefined) item.prix = dto.prix;
    if (dto.disponible !== undefined) item.disponible = dto.disponible;
    if (dto.delaiEstime !== undefined) item.delaiEstime = dto.delaiEstime;
    if (dto.prerequis !== undefined) item.prerequis = dto.prerequis;
    if (dto.nom !== undefined) item.nom = dto.nom;
    if (dto.valeurNormale !== undefined) item.valeurNormale = dto.valeurNormale;
    if (dto.unite !== undefined) item.unite = dto.unite;
    if (dto.categorie !== undefined) item.categorie = dto.categorie;
    return this.catalogueRepo.save(item);
  }

  @Post('catalogue')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: EXAM_CATALOG_MANAGE_ROLES,
    capabilities: [
      Capability.CATALOG_WRITE_LAB,
      Capability.CATALOG_WRITE_IMAGING,
      Capability.PRICE_WRITE_LAB,
      Capability.PRICE_WRITE_IMAGING,
    ],
  })
  @ApiOperation({ summary: 'Ajouter un nouvel examen au catalogue' })
  async addCatalogue(@Body() dto: any) {
    const exists = await this.catalogueRepo.findOne({ where: { code: dto.code } });
    if (exists) throw new BadRequestException(`Le code ${dto.code} existe déjà`);
    const item = this.catalogueRepo.create({
      code: dto.code,
      nom: dto.nom,
      type: dto.type,
      nature: dto.nature || dto.code,
      categorie: dto.categorie || 'Autre',
      prix: dto.prix || 0,
      delaiEstime: dto.delaiEstime,
      prerequis: dto.prerequis,
      valeurNormale: dto.valeurNormale,
      unite: dto.unite,
      disponible: dto.disponible ?? true,
    });
    return this.catalogueRepo.save(item);
  }

  @Get(':id')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer un examen spécifique' })
  @ApiParam({ name: 'id', description: "ID de l'examen" })
  async getExamen(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const examen = await this.examenService.getExamenById(
      id,
      userId,
      membership,
    );
    return plainToInstance(ExamensResponseDto, examen, {
      excludeExtraneousValues: true,
    });
  }

  // Export unitaire
  @Get(':id/export')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: 'Exporter un examen (CSV, PDF, XLSX)' })
  @ApiQuery({ name: 'format', required: true, enum: ['csv', 'pdf', 'xlsx'] })
  async exportExamenUnitaire(
    @Param('id', ParseIntPipe) id: number,
    @Query('format') rawFormat: string,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      const format = String(rawFormat || '').toLowerCase() as
        | 'csv'
        | 'pdf'
        | 'xlsx';
      const file = await this.examenService.exportExamenUnitaire(
        userId,
        id,
        format,
        membership,
      );
      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examen-${id}.csv"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examen-${id}.pdf"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'xlsx') {
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examen-${id}.xlsx"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      throw new BadRequestException('Format non supporté.');
    } catch (err) {
      if (!res.headersSent) {
        const status = (err as any)?.status || 500;
        const message = (err as any)?.message || 'Erreur export examen';
        res.status(status).json({ statusCode: status, message });
      }
      return;
    }
  }

  // Export par patient
  @Get('patient/:id/export')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({
    summary: "Exporter les examens d'un patient (CSV, PDF, XLSX)",
  })
  @ApiParam({ name: 'id', description: 'ID du patient' })
  @ApiQuery({ name: 'format', required: true, enum: ['csv', 'pdf', 'xlsx'] })
  async exportExamensParPatient(
    @Param('id', ParseIntPipe) patientId: number,
    @Query('format') rawFormat: string,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      const format = String(rawFormat || '').toLowerCase() as
        | 'csv'
        | 'pdf'
        | 'xlsx';
      const file = await this.examenService.exportExamensParPatient(
        userId,
        patientId,
        format,
        membership,
      );
      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-patient-${patientId}.csv"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-patient-${patientId}.pdf"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'xlsx') {
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-patient-${patientId}.xlsx"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      throw new BadRequestException('Format non supporté.');
    } catch (err) {
      if (!res.headersSent) {
        const status = (err as any)?.status || 500;
        const message =
          (err as any)?.message || 'Erreur export examens patient';
        res.status(status).json({ statusCode: status, message });
      }
      return;
    }
  }

  // Export par consultation
  @Get('consultation/:id/export')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({
    summary: "Exporter les examens d'une consultation (CSV, PDF, XLSX)",
  })
  @ApiParam({ name: 'id', description: 'ID de la consultation' })
  @ApiQuery({ name: 'format', required: true, enum: ['csv', 'pdf', 'xlsx'] })
  async exportExamensParConsultation(
    @Param('id', ParseIntPipe) consultationId: number,
    @Query('format') rawFormat: string,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      const format = String(rawFormat || '').toLowerCase() as
        | 'csv'
        | 'pdf'
        | 'xlsx';
      const file = await this.examenService.exportExamensParConsultation(
        userId,
        consultationId,
        format,
        membership,
      );
      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-consultation-${consultationId}.csv"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-consultation-${consultationId}.pdf"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'xlsx') {
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-consultation-${consultationId}.xlsx"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      throw new BadRequestException('Format non supporté.');
    } catch (err) {
      if (!res.headersSent) {
        const status = (err as any)?.status || 500;
        const message =
          (err as any)?.message || 'Erreur export examens consultation';
        res.status(status).json({ statusCode: status, message });
      }
      return;
    }
  }

  // Export par suivi d'hospitalisation
  @Get('follow-up/:id/export')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({
    summary:
      "Exporter les examens d'un suivi d'hospitalisation (CSV, PDF, XLSX)",
  })
  @ApiParam({ name: 'id', description: "ID du suivi d'hospitalisation" })
  @ApiQuery({ name: 'format', required: true, enum: ['csv', 'pdf', 'xlsx'] })
  async exportExamensParSuivi(
    @Param('id', ParseIntPipe) followUpId: number,
    @Query('format') rawFormat: string,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      const format = String(rawFormat || '').toLowerCase() as
        | 'csv'
        | 'pdf'
        | 'xlsx';
      const file = await this.examenService.exportExamensParSuivi(
        userId,
        followUpId,
        format,
        membership,
      );
      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-suivi-${followUpId}.csv"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-suivi-${followUpId}.pdf"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      if (format === 'xlsx') {
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="examens-suivi-${followUpId}.xlsx"`,
        );
        res.setHeader('Content-Length', file.length.toString());
        res.end(file);
        return;
      }
      throw new BadRequestException('Format non supporté.');
    } catch (err) {
      if (!res.headersSent) {
        const status = (err as any)?.status || 500;
        const message = (err as any)?.message || 'Erreur export examens suivi';
        res.status(status).json({ statusCode: status, message });
      }
      return;
    }
  }

  @Post(':id/interpretation-ia-contextuelle')
  @RequiredRoles(...EXAM_UPDATE_ROLES)
  @ApiOperation({
    summary: "Interprétation IA contextuelle des résultats d'examen",
  })
  async interpreterResultatsIA(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.interpreterResultatsIA(id, userId, membership);
  }

  @Put(':id/resultats-avec-fichiers')
  @RequiredRoles(...EXAM_UPDATE_ROLES)
  @ApiOperation({
    summary: 'Mettre à jour les résultats avec upload de fichiers',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'fichiers', maxCount: 10 }, // Jusqu'à 10 fichiers
    ]),
  )
  async updateResultatsAvecFichiers(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateExamenResultatsDto,
    @UploadedFiles() files: { fichiers?: Express.Multer.File[] },
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.updateResultatsAvecFichiers(
      id,
      userId,
      updateDto,
      files,
      membership,
    );
  }

  @Get(':id/fichiers')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: "Lister les fichiers de résultats d'un examen" })
  async listerFichiers(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.listerFichiersResultat(id, userId, membership);
  }

  @Get(':id/fichiers/:fileName')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: 'Télécharger un fichier de résultats par nom' })
  async downloadFichier(
    @Param('id', ParseIntPipe) id: number,
    @Param('fileName') fileName: string,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      // ✅ SÉCURITÉ: Sanitiser le nom de fichier pour éviter le Path Traversal
      const sanitizedFileName = fileName
        .replace(/[\/\\\.\.]+/g, '')
        .replace(/\.\./g, '');
      if (
        !sanitizedFileName ||
        sanitizedFileName !==
          fileName.replace(/^[^a-zA-Z0-9]/g, '').replace(/[\/\\]/g, '')
      ) {
        // Vérification supplémentaire: rejeter si le nom contient des séquences de traversal
        if (
          fileName.includes('..') ||
          fileName.includes('/') ||
          fileName.includes('\\')
        ) {
          res
            .status(400)
            .json({ statusCode: 400, message: 'Nom de fichier invalide' });
          return;
        }
      }

      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      const { buffer, filename, size, type } =
        await this.examenService.downloadFichierResultat(
          id,
          userId,
          sanitizedFileName,
          membership,
        );
      // Déterminer le mime-type et l'affichage inline si image/pdf
      const lower = filename.toLowerCase();
      const isPdf = lower.endsWith('.pdf') || type === 'PDF';
      const isImage =
        /(jpg|jpeg|png|gif|webp)$/i.test(lower) || type === 'IMAGE';
      const contentType = isPdf
        ? 'application/pdf'
        : isImage
          ? 'image/' +
            (lower.endsWith('.jpg') || lower.endsWith('.jpeg')
              ? 'jpeg'
              : lower.endsWith('.png')
                ? 'png'
                : lower.endsWith('.gif')
                  ? 'gif'
                  : 'webp')
          : 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader(
        'Content-Disposition',
        `${isPdf || isImage ? 'inline' : 'attachment'}; filename="${filename}"`,
      );
      res.setHeader('Content-Length', size.toString());
      res.end(buffer);
      return;
    } catch (err) {
      if (!res.headersSent) {
        const status = (err as any)?.status || 500;
        const message =
          (err as any)?.message || 'Erreur lors du téléchargement du fichier';
        res.status(status).json({ statusCode: status, message });
      }
      return; // ne rien renvoyer si headers déjà envoyés
    }
  }

  @Delete(':id/fichiers/:fileName')
  @RequiredRoles(...EXAM_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer un fichier de résultats' })
  async supprimerFichier(
    @Param('id', ParseIntPipe) id: number,
    @Param('fileName') fileName: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.supprimerFichierResultat(
      id,
      userId,
      fileName,
      membership,
    );
  }

  @Put(':id/resultats')
  @RequiredRoles(...EXAM_UPDATE_ROLES)
  @ApiOperation({ summary: "Mettre à jour les résultats d'un examen" })
  async updateResultats(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateExamenResultatsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.updateResultats(
      id,
      userId,
      updateDto,
      membership,
    );
  }

  @Get(':id/download')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: "Télécharger un fichier d\'examen" })
  async downloadExamen(
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const fileBuffer = await this.examenService.getExamenFile(
      id,
      userId,
      membership,
    );
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="examen.pdf"');
    return res.send(fileBuffer);
  }

  @Put(':id/valider')
  @RequiredRoles(...EXAM_UPDATE_ROLES)
  @ApiOperation({ summary: 'Valider un examen avec avis et prescription' })
  async validerExamen(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ValiderExamenDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.validerExamen(id, membership, userId, dto);
  }

  @Get('template/:type')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({
    summary: "Obtenir un template de résultat selon le type d'examen",
  })
  @ApiParam({ name: 'type', enum: ExamenType, description: "Type d'examen" })
  async getResultatTemplate(@Param('type') type: ExamenType) {
    const template = await this.examenService.getResultatTemplate(type);
    return {
      message: 'Template de résultat généré',
      template,
      type,
    };
  }

  @Get(':id/ia')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: "Voir l\'interprétation IA d\'un examen" })
  async getInterpretation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const examen = await this.examenService.getExamenById(
      id,
      userId,
      membership,
    );
    return { interpretation: examen.interpretationIA };
  }

  @Put(':id/ia')
  @RequiredRoles(...EXAM_UPDATE_ROLES)
  @ApiOperation({ summary: "Modifier l\'interprétation IA" })
  async updateInterpretation(
    @Param('id', ParseIntPipe) id: number,
    @Body('interpretation') interpretation: any,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.updateInterpretation(
      id,
      userId,
      interpretation,
      membership,
    );
  }

  @Delete(':id')
  @RequiredRoles(...EXAM_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer un examen' })
  async deleteExamen(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.examenService.remove(id, membership, userId);
  }
}
