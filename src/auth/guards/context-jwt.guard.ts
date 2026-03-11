import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';

/**
 * ContextJwtGuard - Ensures request has structure-contextualized JWT
 *
 * SECURITY:
 * - Requires Bearer token with structureId
 * - Validates JWT signature via passport strategy
 * - Ensures user has permission for requested structure
 * - Prevents cross-structure access
 *
 * USAGE:
 * @UseGuards(ContextJwtGuard)
 * async getPatients(@Req() req: Request) { ... }
 *
 * The authenticated user object in req.user will have:
 * - identityId: string
 * - structureId: string (the one they selected)
 * - membershipId: string
 * - roles: string[] (active roles in this structure)
 */
@Injectable()
export class ContextJwtGuard
  extends AuthGuard('context-jwt')
  implements CanActivate
{
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    // Try to authenticate with context-jwt strategy
    const result = super.canActivate(context);
    const isAuthenticated =
      result === true || (result instanceof Promise ? await result : result);

    if (!isAuthenticated) {
      throw new UnauthorizedException('Invalid or expired context JWT');
    }

    const user = request.user as any;

    // ✅ VALIDATION: Must have structureId in token
    if (!user || !user.structureId) {
      throw new UnauthorizedException(
        'Structure context required. Select a structure first.',
      );
    }

    // ✅ VALIDATION: structureId must be extracted from URL if needed
    // This is handled by the route params validation
    // Here we just ensure it exists in the JWT

    return true;
  }
}

@Injectable()
export class OptionalContextJwtGuard
  extends AuthGuard('context-jwt')
  implements CanActivate
{
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const result = await super.canActivate(context);

      // Handle Observable, Promise, or boolean
      if (result instanceof Promise) {
        return await result;
      }

      return result === true;
    } catch {
      // No token provided - that's OK for optional guard
      return true;
    }
  }
}

/**
 * RoleGuard - Checks if user has one of the required roles
 *
 * USAGE:
 * @UseGuards(ContextJwtGuard, new RoleGuard(['ADMIN_HOPITAL', 'MEDECIN_DIRECTEUR']))
 * async deleteStaff(@Req() req: Request) { ... }
 */
@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private readonly requiredRoles: string[]) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as any;

    if (!user || !user.roles) {
      throw new UnauthorizedException('No user context');
    }

    // Check if user has any of the required roles
    const hasRole = this.requiredRoles.some((role) =>
      user.roles.includes(role),
    );

    if (!hasRole) {
      throw new ForbiddenException(
        `Requires one of: ${this.requiredRoles.join(', ')}. ` +
          `You have: ${user.roles.join(', ')}`,
      );
    }

    return true;
  }
}

/**
 * DepartmentGuard - Checks if user can access requested department
 *
 * USAGE:
 * @UseGuards(ContextJwtGuard, DepartmentGuard)
 * async getDepartmentPatients(
 *   @Param('departmentId') departmentId: number,
 *   @Req() req: Request
 * ) { ... }
 */
@Injectable()
export class DepartmentGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as any;

    // Try to get departmentId from:
    // 1. Route params
    // 2. Query params
    // 3. Body (for POST requests)
    const requestedDepartment =
      request.params.departmentId ||
      request.query.departmentId ||
      (request.body?.departmentId && Number(request.body.departmentId));

    if (!requestedDepartment) {
      // No specific department requested, allow
      return true;
    }

    // ✅ Check if user can access this department
    if (
      user.departmentId &&
      user.departmentId !== Number(requestedDepartment)
    ) {
      throw new ForbiddenException(
        `Access denied to department ${requestedDepartment}. ` +
          `You are scoped to department ${user.departmentId}`,
      );
    }

    return true;
  }
}

/**
 * StructureGuard - Validates requested structure matches JWT context
 *
 * USAGE:
 * @UseGuards(ContextJwtGuard, StructureGuard)
 * async getStaffInStructure(
 *   @Param('structureId') structureId: string,
 *   @Req() req: Request
 * ) { ... }
 */
@Injectable()
export class StructureGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as any;

    const requestedStructure =
      request.params.structureId || request.query.structureId;

    if (!requestedStructure) {
      // No specific structure in URL, that's fine
      // User's structureId is already in JWT context
      return true;
    }

    // ✅ Ensure requested structure matches JWT context
    if (user.structureId !== requestedStructure) {
      throw new ForbiddenException(
        `Access denied to structure ${requestedStructure}. ` +
          `Your context is for structure ${user.structureId}`,
      );
    }

    return true;
  }
}
