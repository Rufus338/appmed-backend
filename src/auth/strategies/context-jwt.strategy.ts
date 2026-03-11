import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { Identity } from '../entities/identity.entity';

/**
 * JWT Payload for structure-contextualized access
 *
 * SECURITY:
 * - Contains structureId to scope all operations
 * - Prevents cross-structure data access
 * - Validates membership status at each request
 */
export interface ContextJwtPayload {
  sub: string; // Identity ID
  structureId: string; // Selected structure
  membershipId: string; // Membership in that structure
  departmentId?: number; // Optional department scope
  type: 'structure-context';
  iat?: number;
  exp?: number;
}

/**
 * ContextJwtStrategy - Structure-scoped JWT validation
 *
 * WORKFLOW:
 * 1. User logs in → gets identity JWT
 * 2. User selects structure → gets context JWT (with structureId)
 * 3. All API calls must use context JWT
 * 4. Guard validates:
 *    - JWT signature valid
 *    - structureId present and valid
 *    - Membership still active in that structure
 *    - Identity not deleted/suspended
 */
@Injectable()
export class ContextJwtStrategy extends PassportStrategy(
  Strategy,
  'context-jwt',
) {
  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET not configured');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  /**
   * Validate context JWT and return user info with structure scope
   */
  async validate(payload: ContextJwtPayload) {
    // ✅ SECURITY: Verify payload structure
    if (!payload.sub || !payload.structureId || !payload.membershipId) {
      throw new UnauthorizedException('Invalid token structure');
    }

    if (payload.type !== 'structure-context') {
      throw new UnauthorizedException('Invalid token type');
    }

    // ✅ SECURITY: Verify Identity exists and is not deleted
    const identity = await this.identityRepository.findOne({
      where: { id: payload.sub },
    });

    if (!identity) {
      throw new UnauthorizedException('Identity not found');
    }

    if (identity.isDeleted()) {
      throw new UnauthorizedException('Identity has been deleted');
    }

    // ✅ SECURITY: Verify Membership exists and is ACTIVE
    const membership = await this.membershipRepository.findOne({
      where: {
        id: payload.membershipId,
        identityId: payload.sub,
        structureId: payload.structureId,
      },
    });

    if (!membership) {
      throw new ForbiddenException('Membership not found');
    }

    if (membership.isDeleted()) {
      throw new ForbiddenException('Membership has been deleted');
    }

    if (membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenException(
        `Membership is ${membership.status}, access denied`,
      );
    }

    // ✅ SECURITY: Verify department access if scoped
    if (
      payload.departmentId &&
      !membership.canAccessDepartment(payload.departmentId)
    ) {
      throw new ForbiddenException('Access denied to this department');
    }

    // Return user with structure context
    return {
      identityId: identity.id,
      email: identity.email,
      fullName: identity.fullName,
      membershipId: membership.id,
      structureId: payload.structureId,
      departmentId: payload.departmentId,
      roles: membership.getActiveRoles().map((r) => r.role),
      // This context is used by guards to restrict access
      _context: {
        structureId: payload.structureId,
        membershipId: payload.membershipId,
        departmentId: payload.departmentId,
      },
    };
  }
}
