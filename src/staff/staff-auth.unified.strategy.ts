import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { StaffService } from './staff.service';

export interface StaffJwtPayload {
  sub: number; // Staff ID (cohérent avec auth principal)
  staffRole: string; // Role du staff
  structureId: number; // ID de la structure (User ID)
  type: 'staff'; // Type de token pour différenciation
}

@Injectable()
export class UnifiedStaffJwtStrategy extends PassportStrategy(
  Strategy,
  'staff-jwt-unified',
) {
  constructor(
    private configService: ConfigService,
    private staffService: StaffService,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is required but not configured');
    }
    
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  async validate(payload: StaffJwtPayload) {
    // Vérifier que c'est bien un token staff
    if (payload.type !== 'staff') {
      throw new UnauthorizedException('Token invalide - type non reconnu');
    }

    // Récupérer les informations complètes du staff
    const staff = await this.staffService.findById(payload.sub);
    if (!staff || !staff.user) {
      throw new UnauthorizedException('Staff non trouvé ou inactif');
    }

    // Vérifier que la structure correspond
    if (staff.user.id !== payload.structureId) {
      throw new UnauthorizedException(
        'Token invalide - structure non correspondante',
      );
    }

    return {
      staffId: staff.id,
      staffRole: staff.role,
      structureId: staff.user.id,
      email: staff.email,
      nom: staff.nom,
      // Informations de la structure
      structure: {
        id: staff.user.id,
        name: staff.user.name,
        email: staff.user.email,
      },
    };
  }
}
