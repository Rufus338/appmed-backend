import { Injectable, ForbiddenException } from '@nestjs/common';
import { StaffRole } from '../staff/staff.entity';

export interface Permission {
  resource: string;
  action: string;
  conditions?: Record<string, any>;
}

export interface UserContext {
  userId: number;
  staffId?: number;
  role?: StaffRole;
  departmentId?: number;
}

@Injectable()
export class GranularPermissionsService {
  private readonly rolePermissions = new Map<StaffRole, Permission[]>([
    [StaffRole.ADMIN_LOCAL, [
      { resource: '*', action: '*' }, // Accès total
    ]],
    [StaffRole.MEDECIN, [
      { resource: 'patient', action: 'read' },
      { resource: 'patient', action: 'create' },
      { resource: 'patient', action: 'update' },
      { resource: 'consultation', action: 'read' },
      { resource: 'consultation', action: 'create' },
      { resource: 'consultation', action: 'update' },
      { resource: 'consultation', action: 'delete' },
      { resource: 'ordonnance', action: 'read' },
      { resource: 'ordonnance', action: 'create' },
      { resource: 'ordonnance', action: 'update' },
      { resource: 'examen', action: 'read' },
      { resource: 'examen', action: 'create' },
      { resource: 'examen', action: 'update' },
      { resource: 'acte-chirurgical', action: 'read' },
      { resource: 'acte-chirurgical', action: 'create' },
      { resource: 'acte-chirurgical', action: 'update' },
      { resource: 'hospitalization', action: 'read' },
      { resource: 'hospitalization', action: 'create' },
      { resource: 'hospitalization', action: 'update' },
      { resource: 'staff', action: 'read' },
    ]],
    [StaffRole.INFIRMIER, [
      { resource: 'patient', action: 'read' },
      { resource: 'consultation', action: 'read' },
      { resource: 'consultation', action: 'update' },
      { resource: 'ordonnance', action: 'read' },
      { resource: 'examen', action: 'read' },
      { resource: 'examen', action: 'update' },
      { resource: 'hospitalization', action: 'read' },
      { resource: 'hospitalization', action: 'update' },
      { resource: 'nurse-action', action: 'read' },
      { resource: 'nurse-action', action: 'create' },
      { resource: 'nurse-action', action: 'update' },
    ]],
    [StaffRole.SECRETAIRE, [
      { resource: 'patient', action: 'read' },
      { resource: 'patient', action: 'create' },
      { resource: 'patient', action: 'update' },
      { resource: 'consultation', action: 'read' },
      { resource: 'consultation', action: 'create' },
      { resource: 'ordonnance', action: 'read' },
      { resource: 'examen', action: 'read' },
      { resource: 'waiting-queue', action: 'read' },
      { resource: 'waiting-queue', action: 'create' },
      { resource: 'waiting-queue', action: 'update' },
    ]],
    [StaffRole.LABO, [
      { resource: 'examen', action: 'read' },
      { resource: 'examen', action: 'create' },
      { resource: 'examen', action: 'update' },
      { resource: 'patient', action: 'read' },
    ]],
  ]);

  /**
   * Vérifie si un utilisateur a une permission spécifique
   */
  async hasPermission(
    userContext: UserContext,
    resource: string,
    action: string,
    resourceId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    const { role } = userContext;
    
    if (!role) {
      return false;
    }

    const permissions = this.rolePermissions.get(role) || [];
    
    // Vérifier les permissions génériques
    const hasGenericPermission = permissions.some(permission => 
      (permission.resource === '*' || permission.resource === resource) &&
      (permission.action === '*' || permission.action === action)
    );

    if (hasGenericPermission) {
      // Vérifier les conditions spécifiques
      return this.checkSpecificConditions(userContext, resource, action, resourceId, additionalContext);
    }

    return false;
  }

  /**
   * Vérifie les conditions spécifiques pour une permission
   */
  private async checkSpecificConditions(
    userContext: UserContext,
    resource: string,
    action: string,
    resourceId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    const { userId, staffId, departmentId } = userContext;

    // Règles spécifiques par ressource
    switch (resource) {
      case 'patient':
        return this.checkPatientPermissions(userContext, action, resourceId, additionalContext);
      
      case 'consultation':
        return this.checkConsultationPermissions(userContext, action, resourceId, additionalContext);
      
      case 'ordonnance':
        return this.checkOrdonnancePermissions(userContext, action, resourceId, additionalContext);
      
      case 'examen':
        return this.checkExamenPermissions(userContext, action, resourceId, additionalContext);
      
      case 'acte-chirurgical':
        return this.checkActeChirurgicalPermissions(userContext, action, resourceId, additionalContext);
      
      case 'hospitalization':
        return this.checkHospitalizationPermissions(userContext, action, resourceId, additionalContext);
      
      case 'staff':
        return this.checkStaffPermissions(userContext, action, resourceId, additionalContext);
      
      default:
        return true; // Permission accordée pour les ressources non spécifiées
    }
  }

  /**
   * Vérifie les permissions pour les patients
   */
  private async checkPatientPermissions(
    userContext: UserContext,
    action: string,
    patientId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    const { userId } = userContext;

    // Pour les actions de lecture, vérifier que le patient appartient à la même structure
    if (action === 'read' && patientId) {
      // Ici, vous devriez vérifier en base que le patient appartient à la structure
      // Pour l'instant, on suppose que c'est OK
      return true;
    }

    // Pour les actions de modification, restrictions supplémentaires
    if (['update', 'delete'].includes(action)) {
      // Seuls les médecins et admins peuvent modifier les patients
      return ['MEDECIN', 'ADMIN_LOCAL'].includes(userContext.role || '');
    }

    return true;
  }

  /**
   * Vérifie les permissions pour les consultations
   */
  private async checkConsultationPermissions(
    userContext: UserContext,
    action: string,
    consultationId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    const { staffId } = userContext;

    // Pour les actions de modification, vérifier que le staff a créé la consultation
    if (['update', 'delete'].includes(action) && consultationId) {
      // Ici, vous devriez vérifier en base que le staff a créé la consultation
      // Pour l'instant, on suppose que c'est OK
      return true;
    }

    return true;
  }

  /**
   * Vérifie les permissions pour les ordonnances
   */
  private async checkOrdonnancePermissions(
    userContext: UserContext,
    action: string,
    ordonnanceId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    // Seuls les médecins peuvent créer/modifier les ordonnances
    if (['create', 'update'].includes(action)) {
      return userContext.role === 'MEDECIN';
    }

    return true;
  }

  /**
   * Vérifie les permissions pour les examens
   */
  private async checkExamenPermissions(
    userContext: UserContext,
    action: string,
    examenId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    // Les médecins et le labo peuvent créer/modifier les examens
    if (['create', 'update'].includes(action)) {
      return ['MEDECIN', 'LABO'].includes(userContext.role || '');
    }

    return true;
  }

  /**
   * Vérifie les permissions pour les actes chirurgicaux
   */
  private async checkActeChirurgicalPermissions(
    userContext: UserContext,
    action: string,
    acteId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    // Seuls les médecins peuvent créer/modifier les actes chirurgicaux
    if (['create', 'update'].includes(action)) {
      return userContext.role === 'MEDECIN';
    }

    return true;
  }

  /**
   * Vérifie les permissions pour les hospitalisations
   */
  private async checkHospitalizationPermissions(
    userContext: UserContext,
    action: string,
    hospitalizationId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    // Les médecins et infirmiers peuvent gérer les hospitalisations
    if (['create', 'update'].includes(action)) {
      return ['MEDECIN', 'INFIRMIER'].includes(userContext.role || '');
    }

    return true;
  }

  /**
   * Vérifie les permissions pour le staff
   */
  private async checkStaffPermissions(
    userContext: UserContext,
    action: string,
    staffId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<boolean> {
    // Seuls les admins peuvent gérer le staff
    if (['create', 'update', 'delete'].includes(action)) {
      return userContext.role === 'ADMIN_LOCAL';
    }

    return true;
  }

  /**
   * Vérifie et lance une exception si l'utilisateur n'a pas la permission
   */
  async checkPermissionOrThrow(
    userContext: UserContext,
    resource: string,
    action: string,
    resourceId?: number,
    additionalContext?: Record<string, any>,
  ): Promise<void> {
    const hasPermission = await this.hasPermission(
      userContext,
      resource,
      action,
      resourceId,
      additionalContext,
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        `Accès refusé: ${action} sur ${resource}${resourceId ? ` (ID: ${resourceId})` : ''}`,
      );
    }
  }

  /**
   * Obtient toutes les permissions d'un utilisateur
   */
  getUserPermissions(userContext: UserContext): Permission[] {
    const { role } = userContext;
    
    if (!role) {
      return [];
    }

    return this.rolePermissions.get(role) || [];
  }
} 