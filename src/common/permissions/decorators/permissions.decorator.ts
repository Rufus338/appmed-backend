import { SetMetadata } from '@nestjs/common';
import { Permission, ResourceType, PermissionContext } from '../permissions.constants';

// Métadonnées pour les décorateurs
export const PERMISSIONS_KEY = 'permissions';
export const RESOURCE_KEY = 'resource';
export const PERMISSION_CONTEXT_KEY = 'permission_context';

/**
 * Décorateur pour définir les permissions requises
 * Usage: @RequirePermissions(ResourceType.PATIENT, Permission.CREATE)
 */
export const RequirePermissions = (
  resource: ResourceType,
  ...permissions: Permission[]
) => {
  return (target: any, propertyKey?: string | symbol, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      SetMetadata(RESOURCE_KEY, resource)(target, propertyKey as string | symbol, descriptor);
      SetMetadata(PERMISSIONS_KEY, permissions)(target, propertyKey as string | symbol, descriptor);
    }
  };
};

/**
 * Décorateur pour une permission simple
 * Usage: @RequirePermission(ResourceType.PATIENT, Permission.CREATE)
 */
export const RequirePermission = (
  resource: ResourceType,
  permission: Permission,
  context?: Partial<PermissionContext>
) => {
  return (target: any, propertyKey?: string | symbol, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      SetMetadata(RESOURCE_KEY, resource)(target, propertyKey as string | symbol, descriptor);
      SetMetadata(PERMISSIONS_KEY, [permission])(target, propertyKey as string | symbol, descriptor);
      if (context && propertyKey) {
        SetMetadata(PERMISSION_CONTEXT_KEY, context)(target, propertyKey as string | symbol, descriptor);
      }
    }
  };
};

/**
 * Décorateur pour accès lecture seule
 * Usage: @ReadOnlyAccess(ResourceType.PATIENT)
 */
export const ReadOnlyAccess = (resource: ResourceType) => {
  return RequirePermissions(resource, Permission.READ);
};

/**
 * Décorateur pour accès complet médical
 * Usage: @MedicalAccess(ResourceType.CONSULTATION)
 */
export const MedicalAccess = (resource: ResourceType) => {
  return RequirePermissions(
    resource, 
    Permission.CREATE, 
    Permission.READ, 
    Permission.UPDATE, 
    Permission.VALIDATE
  );
};

/**
 * Décorateur pour accès infirmier
 * Usage: @NurseAccess(ResourceType.NURSE_OBSERVATION)
 */
export const NurseAccess = (resource: ResourceType) => {
  return RequirePermissions(
    resource,
    Permission.CREATE,
    Permission.READ,
    Permission.UPDATE,
    Permission.ADMINISTER
  );
};

/**
 * Décorateur pour accès administrateur local
 * Usage: @AdminAccess(ResourceType.STAFF)
 */
export const AdminAccess = (resource: ResourceType) => {
  return RequirePermissions(
    resource,
    Permission.MANAGE_STAFF,
    Permission.MANAGE_STRUCTURE,
    Permission.VIEW_STATISTICS
  );
};

/**
 * Décorateur pour ressources avec propriétaire
 * Usage: @RequireOwnership(ResourceType.CONSULTATION, Permission.UPDATE)
 */
export const RequireOwnership = (
  resource: ResourceType,
  permission: Permission
) => {
  return RequirePermission(resource, permission, {
    resource,
    action: permission,
    requireOwnership: true
  });
};

/**
 * Décorateur pour bloquer l'accès inter-structures
 * Usage: @StructureOnly(ResourceType.PATIENT, Permission.READ)
 */
export const StructureOnly = (
  resource: ResourceType,
  permission: Permission
) => {
  return RequirePermission(resource, permission, {
    resource,
    action: permission,
    allowCrossStructure: false
  });
};

/**
 * Décorateur pour permissions conditionnelles
 * Usage: @ConditionalPermission(ResourceType.PATIENT, Permission.UPDATE, ['isActive'])
 */
export const ConditionalPermission = (
  resource: ResourceType,
  permission: Permission,
  conditions: string[]
) => {
  return RequirePermission(resource, permission, {
    resource,
    action: permission,
    additionalChecks: conditions
  });
}; 