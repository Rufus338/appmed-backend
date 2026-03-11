import { Injectable } from '@nestjs/common';
import { StaffContext } from '../permissions.service';
import { StaffRole } from '../../../staff/staff.entity';

/**
 * Adaptateur pour convertir les différents formats de données staff
 * en StaffContext unifié pour le système de permissions
 */
@Injectable()
export class StaffContextAdapter {
  
  /**
   * Convertit les données staff JWT en StaffContext
   */
  fromJwtPayload(jwtPayload: any): StaffContext | null {
    if (!jwtPayload?.staffId) {
      return null;
    }

    return {
      staffId: jwtPayload.staffId,
      staffRole: jwtPayload.staffRole || jwtPayload.role,
      structureId: jwtPayload.structureId || jwtPayload.structure_id,
      userId: jwtPayload.userId || jwtPayload.user_id || jwtPayload.sub,
      email: jwtPayload.email,
    };
  }

  /**
   * Convertit une entité Staff en StaffContext
   */
  fromStaffEntity(staff: any): StaffContext | null {
    if (!staff?.id) {
      return null;
    }

    return {
      staffId: staff.id,
      staffRole: staff.role,
      structureId: staff.user?.id || staff.userId,
      userId: staff.user?.id || staff.userId,
      email: staff.email,
    };
  }

  /**
   * Convertit les headers personnalisés en StaffContext
   */
  fromHeaders(headers: any): StaffContext | null {
    if (!headers['x-staff-id']) {
      return null;
    }

    return {
      staffId: parseInt(headers['x-staff-id']),
      staffRole: headers['x-staff-role'] as StaffRole,
      structureId: parseInt(headers['x-structure-id']),
      userId: parseInt(headers['x-user-id']),
      email: headers['x-staff-email'],
    };
  }

  /**
   * Convertit request.user standard en StaffContext
   */
  fromRequestUser(user: any): StaffContext | null {
    if (!user?.staffId && !user?.id) {
      return null;
    }

    return {
      staffId: user.staffId || user.id,
      staffRole: user.staffRole || user.role,
      structureId: user.structureId || user.structure_id,
      userId: user.userId || user.user_id || user.id,
      email: user.email,
    };
  }

  /**
   * Adaptateur universel qui essaie toutes les sources
   */
  adaptFromRequest(request: any): StaffContext | null {
    // Essayer request.user en premier
    if (request.user) {
      const fromUser = this.fromRequestUser(request.user);
      if (fromUser) return fromUser;
    }

    // Essayer request.staff
    if (request.staff) {
      const fromStaff = this.fromStaffEntity(request.staff);
      if (fromStaff) return fromStaff;
    }

    // Essayer les headers
    if (request.headers) {
      const fromHeaders = this.fromHeaders(request.headers);
      if (fromHeaders) return fromHeaders;
    }

    return null;
  }

  /**
   * Valide qu'un StaffContext est complet
   */
  validateStaffContext(context: StaffContext): boolean {
    return !!(
      context.staffId &&
      context.staffRole &&
      context.userId &&
      context.email
    );
  }
} 