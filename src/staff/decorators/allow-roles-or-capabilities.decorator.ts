import { SetMetadata } from '@nestjs/common';
import { StaffRole } from '../entities/membership-role.entity';
import { Capability } from '../entities/membership-capability.entity';

export const ROLES_OR_CAPABILITIES_KEY = 'roles_or_capabilities';

export interface RolesOrCapabilitiesMeta {
  roles?: StaffRole[];
  capabilities?: Capability[];
}

/**
 * 🎚️ AllowRolesOrCapabilities
 *
 * Autorise un endpoint si l'utilisateur possède **AU MOINS** :
 * - un des rôles listés, OU
 * - une des habilitations listées (petites structures).
 *
 * SUPER_ADMIN et le propriétaire de structure bypassent.
 */
export const AllowRolesOrCapabilities = (
  meta: RolesOrCapabilitiesMeta,
) => SetMetadata(ROLES_OR_CAPABILITIES_KEY, meta);
