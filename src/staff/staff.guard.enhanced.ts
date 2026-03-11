import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { StaffService } from './staff.service';
import { UserRole } from '../user/user.entity';
import { StaffRole } from './staff.entity';
import { PermissionCacheService } from '../security/permissions/permission-cache.service';
import { AuditService } from '../audit/audit.service';
import { SecurityAuditService } from '../security/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

export const ROLES_KEY = 'roles';
export const STRUCTURE_ACCESS_KEY = 'structure_access';

export interface StructureAccessConfig {
  requireOwnership?: boolean;
  allowCrossStructure?: boolean;
  allowedRoles?: StaffRole[];
}

/**
 * Enhanced Staff Guard with permissions caching, audit trail, and structure validation
 */
@Injectable()
export class EnhancedStaffGuard implements CanActivate {
  private readonly logger = new Logger(EnhancedStaffGuard.name);

  constructor(
    private jwtService: JwtService,
    private reflector: Reflector,
    private staffService: StaffService,
    private permissionCache: PermissionCacheService,
    private auditService: AuditService,
    private securityAuditService: SecurityAuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const startTime = Date.now();

    try {
      // Extract and validate JWT token
      const token = this.extractTokenFromHeader(request);
      if (!token) {
        await this.logSecurityEvent(request, 'Missing authentication token');
        throw new UnauthorizedException('Token required');
      }

      // Verify and decode JWT
      const payload = await this.verifyToken(token);
      if (!payload) {
        await this.logSecurityEvent(request, 'Invalid token');
        throw new UnauthorizedException('Invalid token');
      }

      // Get or validate staff information
      const staff = await this.validateStaff(payload, request);
      if (!staff) {
        await this.logSecurityEvent(
          request,
          'Staff not found or inactive',
          payload.userId,
        );
        throw new UnauthorizedException('Staff access denied');
      }

      // Attach staff info to request
      request.staff = staff;
      request.user = { ...request.user, staffId: staff.id };

      // Check role-based permissions
      const hasRoleAccess = await this.checkRoleAccess(context, staff);
      if (!hasRoleAccess) {
        await this.logSecurityEvent(
          request,
          `Insufficient role permissions. Required: ${this.getRequiredRoles(context)}, Has: ${staff.role}`,
          staff.user.id,
          staff.id,
        );
        throw new ForbiddenException('Insufficient permissions');
      }

      // Check structure access permissions
      const hasStructureAccess = await this.checkStructureAccess(
        context,
        staff,
        request,
      );
      if (!hasStructureAccess) {
        await this.logSecurityEvent(
          request,
          'Structure access denied',
          staff.user.id,
          staff.id,
        );
        throw new ForbiddenException('Structure access denied');
      }

      // Log successful authentication
      await this.auditService.logAsync({
        userId: staff.user.id,
        staffId: staff.id,
        action: AuditAction.READ,
        resourceType: AuditResourceType.STAFF,
        endpoint: request.url,
        httpMethod: request.method,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        success: true,
        responseTime: Date.now() - startTime,
        metadata: {
          staffRole: staff.role,
          structureId: staff.user.id,
        },
      });

      return true;
    } catch (error) {
      // Log failed authentication
      await this.auditService.logAsync({
        userId: request.user?.id,
        staffId: request.staff?.id,
        action: AuditAction.READ,
        resourceType: AuditResourceType.STAFF,
        endpoint: request.url,
        httpMethod: request.method,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        success: false,
        errorMessage: error instanceof Error ? error.message : String(error),
        responseTime: Date.now() - startTime,
      });

      throw error;
    }
  }

  /**
   * Extract JWT token from Authorization header
   */
  private extractTokenFromHeader(request: any): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }

  /**
   * Verify JWT token with proper error handling
   */
  private async verifyToken(token: string): Promise<any> {
    try {
      return await this.jwtService.verifyAsync(token);
    } catch (error) {
      this.logger.warn(
        `Token verification failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Validate staff with caching
   */
  private async validateStaff(payload: any, request: any): Promise<any> {
    const userId = payload.sub || payload.userId;
    if (!userId) {
      return null;
    }

    try {
      // Check cache first
      const cachedPermissions =
        await this.permissionCache.getUserPermissions(userId);
      if (cachedPermissions?.staffId) {
        // Use cached staff info if available and valid
        const staff = await this.staffService.findByUserId(userId);
        if (staff && staff.id === cachedPermissions.staffId) {
          return staff;
        }
      }

      // Fetch from database
      const staff = await this.staffService.findByUserId(userId);
      if (!staff) {
        return null;
      }

      // Cache the staff permissions
      await this.permissionCache.setUserPermissions({
        userId: staff.user.id,
        userRole: UserRole.USER, // Assuming staff are users
        staffId: staff.id,
        staffRole: staff.role,
        structureId: staff.user.id,
        permissions: this.getStaffPermissions(staff.role),
        canAccessPatients: [], // Would be populated based on structure
        canAccessStructures: [staff.user.id],
        lastUpdated: new Date(),
      });

      return staff;
    } catch (error) {
      this.logger.error('Failed to validate staff', error);
      return null;
    }
  }

  /**
   * Check role-based access with caching
   */
  private async checkRoleAccess(
    context: ExecutionContext,
    staff: any,
  ): Promise<boolean> {
    const requiredRoles = this.getRequiredRoles(context);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true; // No specific role required
    }

    // Check cache first
    const cacheKey = `role_access:${staff.id}:${requiredRoles.join(',')}`;
    const cached = await this.permissionCache.checkPermission(
      staff.user.id,
      'access',
      'role',
      undefined,
      staff.id,
    );

    if (cached !== null) {
      return cached;
    }

    // Check role permissions
    const hasRole = requiredRoles.includes(staff.role);

    // Cache the result
    await this.permissionCache.setPermission(
      staff.user.id,
      'access',
      'role',
      hasRole,
      undefined,
      staff.id,
    );

    return hasRole;
  }

  /**
   * Check structure-level access permissions
   */
  private async checkStructureAccess(
    context: ExecutionContext,
    staff: any,
    request: any,
  ): Promise<boolean> {
    const structureConfig = this.reflector.get<StructureAccessConfig>(
      STRUCTURE_ACCESS_KEY,
      context.getHandler(),
    );

    if (!structureConfig) {
      return true; // No specific structure requirements
    }

    // Extract target structure ID from request (could be in params, body, or query)
    const targetStructureId = this.extractStructureId(request);
    if (!targetStructureId) {
      return true; // No specific structure being accessed
    }

    // Check if staff belongs to the target structure
    const staffStructureId = staff.user.id;

    // Allow access to own structure
    if (targetStructureId === staffStructureId) {
      return true;
    }

    // Check if cross-structure access is allowed
    if (!structureConfig.allowCrossStructure) {
      return false;
    }

    // Check if staff role allows cross-structure access
    if (
      structureConfig.allowedRoles &&
      !structureConfig.allowedRoles.includes(staff.role)
    ) {
      return false;
    }

    // For ADMIN_LOCAL and above, allow cross-structure access
    const privilegedRoles = [StaffRole.ADMIN_LOCAL, StaffRole.MEDECIN];
    return privilegedRoles.includes(staff.role);
  }

  /**
   * Extract structure ID from request parameters
   */
  private extractStructureId(request: any): number | null {
    // Check various possible locations for structure ID
    const sources = [
      request.params?.structureId,
      request.params?.userId, // Structure ID might be passed as userId
      request.body?.structureId,
      request.body?.userId,
      request.query?.structureId,
      request.query?.userId,
    ];

    for (const source of sources) {
      if (source && !isNaN(parseInt(source))) {
        return parseInt(source);
      }
    }

    return null;
  }

  /**
   * Get required roles from metadata
   */
  private getRequiredRoles(context: ExecutionContext): StaffRole[] {
    return (
      this.reflector.get<StaffRole[]>(ROLES_KEY, context.getHandler()) || []
    );
  }

  /**
   * Get default permissions for a staff role
   */
  private getStaffPermissions(role: StaffRole): string[] {
    const basePermissions = ['read:own_patients', 'read:own_consultations'];

    switch (role) {
      case StaffRole.ADMIN_LOCAL:
        return [
          ...basePermissions,
          'read:all_patients',
          'write:all_patients',
          'delete:patients',
          'read:staff',
          'write:staff',
          'read:stats',
          'export:data',
        ];
      case StaffRole.MEDECIN:
        return [
          ...basePermissions,
          'write:patients',
          'write:consultations',
          'write:ordonnances',
          'write:examens',
          'validate:consultations',
          'read:stats',
        ];
      case StaffRole.SECRETAIRE:
        return [
          ...basePermissions,
          'write:patients',
          'read:consultations',
          'schedule:appointments',
        ];
      case StaffRole.INFIRMIER:
        return [
          ...basePermissions,
          'read:consultations',
          'write:examens',
          'read:ordonnances',
        ];
      case StaffRole.LABO:
        return [
          ...basePermissions,
          'read:examens',
          'write:examens',
          'validate:examens',
        ];
      default:
        return basePermissions;
    }
  }

  /**
   * Log security events for audit trail
   */
  private async logSecurityEvent(
    request: any,
    message: string,
    userId?: number,
    staffId?: number,
  ): Promise<void> {
    try {
      // Use the security-focused audit service which expects an AuditEvent object
      await this.securityAuditService.logSecurityEvent({
        userId,
        staffId,
        action: message ?? 'SECURITY_EVENT',
        resource: request.url,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
        success: true,
        details: {
          endpoint: request.url,
          method: request.method,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to log security event: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
