import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrintService } from './print.service';
import { PrintTokenService } from './print-token.service';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  BILLING_READ_ROLES,
  BILLING_EXPORT_ROLES,
  CONSULTATION_READ_ROLES,
  EXAM_READ_ROLES,
  PRESCRIPTION_READ_ROLES,
} from '../staff/permissions/role-groups';

/**
 * PrintTokenController
 * ---------------------------------------------------------------
 * Deux familles de routes :
 *
 * 1. `POST /api/print/session` — SOUS les guards JWT normaux.
 *    Échange le JWT de l'utilisateur (déjà validé + binding OK) contre
 *    un JETON OPAQUE `pt` à usage unique / TTL court. Le JWT ne
 *    transite jamais dans l'URL.
 *
 * 2. `GET /api/print/t/...` — SANS guards JWT (contrôleur séparé).
 *    Valide le jeton opaque `pt` via PrintTokenService (SANS binding
 *    ni User-Agent, car le jeton est né d'un JWT déjà vérifié). Utilisé
 *    par la page /print (navigateur utilisateur) et par Puppeteer.
 *
 * ⚠️ Le jeton opaque est la SEULE chose portée dans l'URL de la page
 * d'impression — jamais le JWT.
 */

// Routes protégées par le JWT classique : création du jeton opaque
@ApiTags('Impression & Export')
@UseStaffGuards()
@Controller('print')
export class PrintSessionController {
  constructor(private readonly printTokenService: PrintTokenService) {}

  @Post('session')
  @RequiredRoles(
    ...BILLING_READ_ROLES,
    ...BILLING_EXPORT_ROLES,
    ...CONSULTATION_READ_ROLES,
    ...EXAM_READ_ROLES,
    ...PRESCRIPTION_READ_ROLES,
  )
  @ApiOperation({
    summary: "Créer un jeton d'impression opaque (échange contre le JWT)",
  })
  async createSession(@GetMembership() membership: StaffMembership) {
    // Le userId réel est résolu à la consommation via
    // PrintService.resolveUserId(structureId). On ne stocke que la structure.
    const token = this.printTokenService.createToken(membership.structureId, 0);
    return {
      token,
      ttlSeconds: Number(process.env.PRINT_TOKEN_TTL_SECONDS || 60),
    };
  }
}

// Routes SANS guards JWT : valident le jeton opaque `pt`
@ApiTags('Impression & Export')
@Controller('print/t')
export class PrintTokenDataController {
  constructor(
    private readonly printService: PrintService,
    private readonly printTokenService: PrintTokenService,
  ) {}

  private async resolve(query: { pt?: string }): Promise<{ structureId: string; userId: number }> {
    return this.printTokenService.requireToken(query.pt, false);
  }

  @Get('factures/:id/impression')
  @ApiOperation({ summary: "Données d'impression d'une facture (jeton opaque)" })
  async facture(
    @Param('id', ParseIntPipe) id: number,
    @Query('pt') pt?: string,
  ) {
    const resolved = await this.resolve({ pt });
    const userId = await this.printService.resolveUserId(resolved.structureId);
    return this.printService.getFactureData(id, userId);
  }

  @Get('consultations/:id/impression')
  @ApiOperation({ summary: "Données d'impression d'une consultation (jeton opaque)" })
  async consultation(
    @Param('id', ParseIntPipe) id: number,
    @Query('pt') pt?: string,
  ) {
    const resolved = await this.resolve({ pt });
    const userId = await this.printService.resolveUserId(resolved.structureId);
    return this.printService.getConsultationData(id, userId);
  }

  @Get('examens/:id/impression')
  @ApiOperation({ summary: "Données d'impression des résultats (jeton opaque)" })
  async examens(
    @Param('id', ParseIntPipe) id: number,
    @Query('pt') pt?: string,
  ) {
    const resolved = await this.resolve({ pt });
    const userId = await this.printService.resolveUserId(resolved.structureId);
    return this.printService.getExamensData(id, userId);
  }

  @Get('ordonnances/:id/impression')
  @ApiOperation({ summary: "Données d'impression d'une ordonnance (jeton opaque)" })
  async ordonnance(
    @Param('id', ParseIntPipe) id: number,
    @Query('pt') pt?: string,
  ) {
    const resolved = await this.resolve({ pt });
    const userId = await this.printService.resolveUserId(resolved.structureId);
    return this.printService.getOrdonnanceData(id, userId);
  }

  @Get('paiements-groupes/:groupeId/impression')
  @ApiOperation({ summary: "Données d'impression d'un reçu de paiement groupé (jeton opaque)" })
  async paiementGroupe(
    @Param('groupeId') groupeId: string,
    @Query('pt') pt?: string,
  ) {
    const resolved = await this.resolve({ pt });
    const userId = await this.printService.resolveUserId(resolved.structureId);
    return this.printService.getPaiementGroupeData(groupeId, userId);
  }

  @Get('rapports/financier/impression')
  @ApiOperation({ summary: "Données d'impression du rapport financier (jeton opaque)" })
  async rapportFinancier(
    @Query('pt') pt?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const resolved = await this.resolve({ pt });
    const userId = await this.printService.resolveUserId(resolved.structureId);
    return this.printService.getRapportFinancierData(userId, {
      startDate,
      endDate,
    });
  }
}
