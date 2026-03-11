import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

// Services unifiés
import { PermissionsService } from './permissions.service.unified';
import { RolesGuard } from './guards/roles.guard.unified';

// Constants
import './permissions.constants';

/**
 * Module de permissions unifié
 * 
 * Centralise toute la logique d'autorisation et de permissions
 * Supprime la duplication entre PermissionsService et autres systèmes
 */
@Global()
@Module({
  imports: [
    ConfigModule,
  ],
  providers: [
    // Service de permissions centralisé
    PermissionsService,
    
    // Guard de rôles unifié
    RolesGuard,
  ],
  exports: [
    // Services disponibles globalement
    PermissionsService,
    RolesGuard,
  ],
})
export class PermissionsUnifiedModule {} 