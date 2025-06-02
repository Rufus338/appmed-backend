// ✅ ia.controller.ts - mis à jour
import {
  Controller,
  Post,
  Param,
  Body,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { IAService } from './ia.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/user.entity';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { User } from '../user/user.entity';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';

@ApiTags('IA')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ia')
export class IAController {
  constructor(private readonly iaService: IAService) {}

  @Post('analyse-consultation')
  @Roles(UserRole.USER)
  @ApiOperation({ summary: 'Analyser une consultation avec IA' })
  async analyserConsultation(
    @Body('consultationId', ParseIntPipe) consultationId: number,
    @GetUser() user: User,
  ) {
    return this.iaService.analyseConsultationComplete(consultationId, user.id);
  }

  @Post('interpretation-examen/:id')
  @Roles(UserRole.USER)
  @ApiOperation({
    summary: 'Générer une interprétation IA JSON d’un examen (non sauvegardée)',
  })
  async getInterpretationIA(
    @Param('id', ParseIntPipe) id: number,
    @GetUser() user: User,
  ) {
    return this.iaService.generateInterpretationExamenJson(id, user.id);
  }
}
