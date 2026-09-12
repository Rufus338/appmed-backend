import {
  Controller,
  Get,
  Param,
  Query,
  ParseIntPipe,
  Header,
  StreamableFile,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { PrintService } from './print.service';
import { PrintPdfService } from './print-pdf.service';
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
 * PrintController
 * ---------------------------------------------------------------
 * Routes qui alimentent la page d'impression React unique
 * (/print/:type/:id). Chaque endpoint construit le JSON attendu par
 * les composants src/documents/*, avec le branding de la structure.
 *
 * Montées sous le préfixe global `/api` → `/api/print/...`
 */

@ApiTags('Impression & Export')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('print')
export class PrintController {
  constructor(
    private readonly printService: PrintService,
    private readonly printPdfService: PrintPdfService,
  ) {}

  private async getUserId(membership: StaffMembership): Promise<number> {
    return this.printService.resolveUserId(membership.structureId);
  }

  @Get('factures/:id/impression')
  @RequiredRoles(...BILLING_READ_ROLES, ...BILLING_EXPORT_ROLES)
  @ApiOperation({ summary: 'Données d\'impression d\'une facture' })
  async facture(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserId(membership);
    return this.printService.getFactureData(id, userId);
  }

  @Get('consultations/:id/impression')
  @RequiredRoles(...CONSULTATION_READ_ROLES)
  @ApiOperation({ summary: 'Données d\'impression d\'une consultation' })
  async consultation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserId(membership);
    return this.printService.getConsultationData(id, userId);
  }

  @Get('examens/:id/impression')
  @RequiredRoles(...EXAM_READ_ROLES)
  @ApiOperation({ summary: "Données d'impression des résultats d'examen" })
  async examens(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserId(membership);
    return this.printService.getExamensData(id, userId);
  }

  @Get('ordonnances/:id/impression')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({ summary: "Données d'impression d'une ordonnance" })
  async ordonnance(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserId(membership);
    return this.printService.getOrdonnanceData(id, userId);
  }

  @Get('paiements-groupes/:groupeId/impression')
  @RequiredRoles(...BILLING_READ_ROLES, ...BILLING_EXPORT_ROLES)
  @ApiOperation({ summary: "Données d'impression d'un reçu de paiement groupé" })
  async paiementGroupe(
    @Param('groupeId') groupeId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserId(membership);
    return this.printService.getPaiementGroupeData(groupeId, userId);
  }

  @Get('rapports/financier/impression')
  @RequiredRoles(...BILLING_READ_ROLES, ...BILLING_EXPORT_ROLES)
  @ApiOperation({ summary: "Données d'impression du rapport financier" })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async rapportFinancier(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.getUserId(membership);
    return this.printService.getRapportFinancierData(userId, {
      startDate,
      endDate,
    });
  }

  // ============ GÉNÉRATION PDF (Puppeteer) ============

  @Get('diagnostic')
  @RequiredRoles(...BILLING_READ_ROLES, ...BILLING_EXPORT_ROLES)
  @ApiOperation({
    summary:
      "Diagnostic de l'impression PDF (URL frontend, binaire Chromium, Puppeteer)",
  })
  @ApiQuery({
    name: 'launch',
    required: false,
    type: String,
    description: '1 pour tenter un lancement réel de Chromium',
  })
  async diagnostic(@Query('launch') launch?: string) {
    return this.printPdfService.diagnose(
      launch === '1' || launch === 'true',
    );
  }

  @Get('pdf/:type/:id')
  @RequiredRoles(
    ...BILLING_READ_ROLES,
    ...BILLING_EXPORT_ROLES,
    ...CONSULTATION_READ_ROLES,
    ...EXAM_READ_ROLES,
    ...PRESCRIPTION_READ_ROLES,
  )
  @ApiOperation({ summary: 'Générer le PDF d\'un document (Puppeteer)' })
  @Header('Content-Type', 'application/pdf')
  async pdf(
    @Param('type') type: string,
    @Param('id') id: string,
    @Query() query: Record<string, string>,
    @GetMembership() membership: StaffMembership,
    @Req() req: any,
  ): Promise<StreamableFile> {
    await this.getUserId(membership); // Vérifie l'accès à la structure
    const authHeader = req?.headers?.authorization as string | undefined;
    // Le JWT est utilisé UNIQUEMENT pour vérifier l'accès (fait par les
    // guards ci-dessus) — il n'est JAMAIS mis dans l'URL de la page /print.
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : undefined;
    if (!token) {
      // Ne devrait pas arriver (guards), mais par sécurité on refuse.
      return new StreamableFile(Buffer.alloc(0), {
        type: 'application/pdf',
        disposition: 'attachment; filename="empty.pdf"',
      });
    }

    // 🔑 Le jeton opaque `pt` est créé par PrintPdfService APRÈS que
    // Chromium est prêt (évite l'expiration pendant le cold start).
    const buffer = await this.printPdfService.generatePdf(
      type,
      id,
      membership.structureId,
      query,
    );

    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${type}-${id}.pdf"`,
    });
  }

  @Get('pdf/:type')
  @RequiredRoles(
    ...BILLING_READ_ROLES,
    ...BILLING_EXPORT_ROLES,
    ...CONSULTATION_READ_ROLES,
    ...EXAM_READ_ROLES,
    ...PRESCRIPTION_READ_ROLES,
  )
  @ApiOperation({ summary: 'Générer le PDF d\'un document sans ID (ex: rapport financier)' })
  @Header('Content-Type', 'application/pdf')
  async pdfNoId(
    @Param('type') type: string,
    @Query() query: Record<string, string>,
    @GetMembership() membership: StaffMembership,
    @Req() req: any,
  ): Promise<StreamableFile> {
    await this.getUserId(membership);
    const authHeader = req?.headers?.authorization as string | undefined;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : undefined;
    if (!token) {
      return new StreamableFile(Buffer.alloc(0), {
        type: 'application/pdf',
        disposition: 'attachment; filename="empty.pdf"',
      });
    }

    const buffer = await this.printPdfService.generatePdf(
      type,
      '',
      membership.structureId,
      query,
    );

    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${type}.pdf"`,
    });
  }
}
