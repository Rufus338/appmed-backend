import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { BreakGlassRequest } from './entities/break-glass-request.entity';
import { BreakGlassSession } from './entities/break-glass-session.entity';
import { BreakGlassPostIncidentReview } from './entities/break-glass-post-incident-review.entity';
import { Patient } from '../patient/patient.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { BreakGlassService } from './break-glass.service';
import { BreakGlassController } from './break-glass.controller';
import { BreakGlassGuard } from './break-glass.guard';
import { PostIncidentReviewService } from './post-incident-review.service';
import { AuditModule } from '../audit/audit.module';
import { SecurityModule } from '../security/security.module';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Module: BreakGlassModule
 *
 * Fournit l'infrastructure complète pour le workflow break-glass:
 * - Entities: BreakGlassRequest, BreakGlassSession
 * - Service: BreakGlassService (business logic, cron jobs)
 * - Controller: BreakGlassController (REST API endpoints)
 * - Guard: BreakGlassGuard (enforcement sur endpoints sensibles)
 *
 * Usage dans d'autres modules:
 *
 * ```typescript
 * @Module({
 *   imports: [BreakGlassModule],
 *   controllers: [PatientController],
 * })
 * export class PatientModule {}
 * ```
 *
 * Puis dans un controller:
 *
 * ```typescript
 * @Get('patients/:patientId/consultations')
 * @UseGuards(BreakGlassGuard)
 * @RequireBreakGlass()
 * async getConsultations(@Param('patientId') patientId: number) {
 *   // Nécessite break-glass si cross-tenant
 * }
 * ```
 */

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BreakGlassRequest,
      BreakGlassSession,
      BreakGlassPostIncidentReview,
      Patient,
      // ✅ Repositories requis par SecureAuthGuard (@UseStaffGuards)
      Identity,
      StaffMembership,
    ]),
    ScheduleModule.forRoot(), // Pour les cron jobs d'expiration
    AuditModule, // Pour les audit logs forensic
    // ✅ SecureAuthGuard (@UseStaffGuards) dépend de JwtService
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET is required');
        return {
          secret,
          signOptions: {
            expiresIn:
              configService.get<string>('JWT_EXPIRATION') ||
              process.env.JWT_EXPIRATION ||
              '3600s',
          },
        } as any;
      },
    }),
    forwardRef(() => SecurityModule),
  ],
  providers: [BreakGlassService, BreakGlassGuard, PostIncidentReviewService],
  controllers: [BreakGlassController],
  exports: [BreakGlassService, BreakGlassGuard, PostIncidentReviewService],
})
export class BreakGlassModule {}
