import { Module, forwardRef } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { MedicalSearchController } from './controllers/medical-search.controller';
import { MedicalSearchService } from './services/medical-search.service';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

/**
 * 🔎 Recherche & Analyse — moteur de recherche médicale multicritère.
 *
 * `SecurityModule` fournit `EncryptionService` : indispensable pour déchiffrer
 * les champs cliniques côté serveur (le chiffrement de niveau champ interdit
 * toute recherche SQL directe sur ces colonnes).
 */
@Module({
  imports: [
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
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
  controllers: [MedicalSearchController],
  providers: [MedicalSearchService, LegacyCompatibilityService],
  exports: [MedicalSearchService],
})
export class SearchModule {}
