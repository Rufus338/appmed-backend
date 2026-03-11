import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { Identity } from '../entities/identity.entity';
import { ContextJwtPayload } from '../strategies/context-jwt.strategy';
import {
  SelectStructureDto,
  SelectStructureResponseDto,
} from '../dto/select-structure.dto';

/**
 * AuthContextService - Manages structure selection and context JWT generation
 *
 * WORKFLOW:
 * 1. User logs in with email/password → gets identity JWT
 * 2. User calls select-structure with structureId
 * 3. This service:
 *    - Validates user has membership in that structure
 *    - Validates membership is ACTIVE
 *    - Generates context JWT with structureId baked in
 * 4. Frontend uses context JWT for all subsequent API calls
 *
 * SECURITY:
 * - Cannot access structures user doesn't have membership in
 * - Cannot select suspended/terminated memberships
 * - Cannot access if identity is deleted
 */
@Injectable()
export class AuthContextService {
  private readonly logger = new Logger(AuthContextService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
  ) {}

  /**
   * Handle structure selection after login
   *
   * Validates user can access the selected structure and generates context JWT
   */
  async selectStructure(
    identityId: string,
    dto: SelectStructureDto,
  ): Promise<SelectStructureResponseDto> {
    const { structureId, membershipId, departmentId } = dto;

    this.logger.log(
      `Structure selection: identity=${identityId}, structure=${structureId}, membership=${membershipId}`,
    );

    // ✅ VALIDATION: Identity exists and not deleted
    const identity = await this.identityRepository.findOne({
      where: { id: identityId },
    });

    if (!identity) {
      throw new UnauthorizedException('Identity not found');
    }

    if (identity.isDeleted()) {
      throw new UnauthorizedException('Identity has been deleted');
    }

    // ✅ VALIDATION: Membership exists and belongs to this identity
    const membership = await this.membershipRepository.findOne({
      where: {
        id: membershipId,
        identityId: identityId,
        structureId: structureId,
      },
      relations: ['roles'],
    });

    if (!membership) {
      throw new ForbiddenException(
        'You do not have a membership in this structure',
      );
    }

    // ✅ VALIDATION: Membership is not deleted
    if (membership.isDeleted()) {
      throw new ForbiddenException('This membership has been deleted');
    }

    // ✅ VALIDATION: Membership is ACTIVE
    if (membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenException(
        `Your membership is ${membership.status} in this structure. Access denied.`,
      );
    }

    // ✅ VALIDATION: Get active roles
    const activeRoles = membership.getActiveRoles();
    if (activeRoles.length === 0) {
      throw new ForbiddenException('No active roles in this structure');
    }

    // ✅ VALIDATION: Department access if specified
    if (departmentId && !membership.canAccessDepartment(departmentId)) {
      throw new ForbiddenException('Access denied to this department');
    }

    // ✅ GENERATE CONTEXT JWT with structure baked in
    const payload: ContextJwtPayload = {
      sub: identityId,
      structureId: structureId,
      membershipId: membershipId,
      departmentId: departmentId,
      type: 'structure-context',
    };

    const jwtSecret = this.configService.get<string>('JWT_SECRET');
    const contextAccessToken = this.jwtService.sign(payload, {
      secret: jwtSecret,
      expiresIn: '8h', // 8 hour context validity
    });

    this.logger.log(
      `Context JWT generated for identity=${identityId} in structure=${structureId}`,
    );

    // Get structure info for response
    const structureInfo = await this.getStructureInfo(structureId);

    return {
      contextAccessToken,
      expiresIn: 28800, // 8 hours in seconds
      structureInfo,
    };
  }

  /**
   * Get available structures for an identity
   *
   * Returns list of structures user has ACTIVE membership in
   */
  async getAvailableStructures(identityId: string): Promise<
    Array<{
      id: string;
      name: string;
      type: string;
      membershipId: string;
      status: MembershipStatus;
      departmentId?: number;
    }>
  > {
    const memberships = await this.membershipRepository.find({
      where: {
        identityId: identityId,
      },
    });

    // Filter out deleted memberships
    const activeMemberships = memberships.filter((m) => !m.isDeleted());

    // Get structure info for each membership (placeholder - would fetch from Structure entity)
    return activeMemberships.map((m) => ({
      id: m.structureId,
      name: `Structure ${m.structureId.substring(0, 8)}`, // Placeholder
      type: 'HOSPITAL', // Placeholder
      membershipId: m.id,
      status: m.status,
      departmentId: m.departmentId,
    }));
  }

  /**
   * Get structure information
   *
   * Placeholder - would fetch from Structure entity in full implementation
   */
  private async getStructureInfo(structureId: string): Promise<{
    id: string;
    name: string;
    type: string;
    departments?: Array<{ id: number; name: string }>;
  }> {
    // TODO: Implement full structure fetching when Structure entity is available
    return {
      id: structureId,
      name: `Structure ${structureId.substring(0, 8)}`,
      type: 'HOSPITAL',
      departments: [],
    };
  }
}
