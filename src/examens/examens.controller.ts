import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Param,
  Body,
  Res,
  Query,
  ParseIntPipe,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { ExamenService } from './examens.service';
import { IAService } from '../ia/ia.service';
import { CreateExamenDto } from './dto/create-examen.dto';
import { UpdateExamenDto } from './dto/update-examen.dto';
import { ValiderExamenDto } from './dto/valider-examen.dto';
import { GetExamensDto } from './dto/get-examens.dto';
import { ExamensResponseDto } from './dto/examen-response.dto';
import { plainToInstance } from 'class-transformer';
import { StaffGuard } from '../staff/staff.guard';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { StaffRole } from '../staff/staff.entity';

@ApiTags('Examens')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('examens')
export class ExamensController {
  constructor(
    private readonly examenService: ExamenService,
    private readonly iaService: IAService,
  ) {}

  @Post()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO)
  @ApiOperation({ summary: 'Créer un examen pour une consultation' })
  async createExamen(
    @Body() dto: CreateExamenDto,
    @GetStaff('userId') userId: number,
  ) {
    const examen = await this.examenService.create(dto, userId);
    return plainToInstance(ExamensResponseDto, examen, { excludeExtraneousValues: true });
  }

  @Patch(':id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO)
  @ApiOperation({ summary: 'Mettre à jour un examen' })
  async updateExamen(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExamenDto,
    @GetStaff('userId') userId: number,
  ) {
    const updated = await this.examenService.update(id, userId, dto);
    return plainToInstance(ExamensResponseDto, updated, { excludeExtraneousValues: true });
  }

  @Get()
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Lister mes examens (pagination + filtres)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'nature', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['ASC', 'DESC'] })
  async getMyExamens(
    @Query() query: GetExamensDto,
    @GetStaff('userId') userId: number,
  ) {
    const result = await this.examenService.findByUser(userId, query);
    return {
      ...result,
      data: plainToInstance(ExamensResponseDto, result.data, { excludeExtraneousValues: true }),
    };
  }

  @Get('patient/:id')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Lister les examens d\'un patient (pagination)' })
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
    @GetStaff('userId') userId: number,
  ) {
    const result = await this.examenService.findByPatient(patientId, userId, query);
    return {
      ...result,
      data: plainToInstance(ExamensResponseDto, result.data, { excludeExtraneousValues: true }),
    };
  }

  @Get('export')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Exporter les examens (CSV ou PDF)' })
  @ApiQuery({ name: 'format', required: true, enum: ['csv', 'pdf'] })
  async exportExamens(
    @Query() query: GetExamensDto,
    @Query('format') format: 'csv' | 'pdf',
    @Res() res: Response,
    @GetStaff('userId') userId: number,
  ) {
    const file = await this.examenService.exportExamens(userId, query, format);

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="examens.csv"',
      );
      return res.send(file);
    }

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="examens.pdf"',
      );
      return res.send(file);
    }

    throw new BadRequestException(
      'Format non supporté. Choisissez csv ou pdf.',
    );
  }

  @Post(':id/analyse')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO)
  @ApiOperation({ summary: 'Interpréter un examen avec IA' })
  async analyseExamenIA(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
  ) {
    return this.iaService.analyseExamens(id, userId);
  }

  @Get(':id/ia')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO)
  @ApiOperation({ summary: "Voir l\'interprétation IA d\'un examen" })
  async getInterpretation(
    @Param('id', ParseIntPipe) id: number,
    @GetStaff('userId') userId: number,
  ) {
    const examen = await this.examenService.getExamenById(id, userId);
    return { interpretation: examen.interpretationIA };
  }

  @Put(':id/ia')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO)
  @ApiOperation({ summary: "Modifier l\'interprétation IA" })
  async updateInterpretation(
    @Param('id', ParseIntPipe) id: number,
    @Body('interpretation') interpretation: any,
    @GetStaff('userId') userId: number,
  ) {
    return this.examenService.updateInterpretation(id, userId, interpretation);
  }

  @Get(':id/download')
  @RolesInternes(StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: "Télécharger un fichier d\'examen" })
  async downloadExamen(
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
    @GetStaff('userId') userId: number,
  ) {
    const { filePath } = await this.examenService.getExamenFile(id, userId);
    return res.download(filePath);
  }

  @Put(':id/valider')
  @RolesInternes(StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Valider un examen avec avis et prescription' })
  async validerExamen(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ValiderExamenDto,
    @GetStaff('userId') userId: number,
  ) {
    return this.examenService.validerExamen(id, userId, dto);
  }
}
