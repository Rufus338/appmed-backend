import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AnalyticsController } from './controllers/analytics.controller';
import { AnalyticsCatalogController } from './controllers/analytics-catalog.controller';
import { AnalyticsRollupController } from './controllers/analytics-rollup.controller';
import { AnalyticsQueryService } from './services/analytics-query.service';
import { AnalyticsCacheService } from './services/analytics-cache.service';
import { AnalyticsCatalogService } from './services/analytics-catalog.service';
import { AnalyticsExportService } from './services/analytics-export.service';
import { AnalyticsRollupService } from './services/analytics-rollup.service';
import { AnalyticsRollupCronService } from './services/analytics-rollup-cron.service';
import { AnalyticsDataSourceService } from './services/analytics-data-source.service';
import { AnalyticsDailyMetric } from './entities/analytics-daily-metric.entity';
import { DiagnosisModule } from '../diagnosis/diagnosis.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AnalyticsDailyMetric]),
    DiagnosisModule,
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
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
  ],
  controllers: [
    AnalyticsController,
    AnalyticsCatalogController,
    AnalyticsRollupController,
  ],
  providers: [
    AnalyticsQueryService,
    AnalyticsCacheService,
    AnalyticsCatalogService,
    AnalyticsExportService,
    AnalyticsRollupService,
    AnalyticsRollupCronService,
    AnalyticsDataSourceService,
    LegacyCompatibilityService,
  ],
  exports: [
    AnalyticsQueryService,
    AnalyticsCacheService,
    AnalyticsCatalogService,
    AnalyticsExportService,
    AnalyticsRollupService,
    AnalyticsDataSourceService,
  ],
})
export class AnalyticsModule {}
