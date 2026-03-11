/**
 * 📋 src/staff/decorators/use-staff-guards.decorator.ts
 *
 * Décorateur centralisé pour encapsuler la pile complète de guards staff.
 *
 * ✅ OBJECTIF :
 * - Éliminer la répétition de @UseGuards(...) dans les controllers staff
 * - Garantir qu'aucun guard n'est oublié
 * - Simplifier l'ajout de nouveaux guards futurs
 *
 * 📌 USAGE :
 *
 * @Controller('patients')
 * @UseStaffGuards()
 * export class PatientController { ... }
 *
 * À la place de :
 *
 * @Controller('patients')
 * @UseGuards(SecureAuthGuard, MembershipGuard, TenantIsolationGuard, DepartmentScopeGuard, RoleBasedGuard)
 * export class PatientController { ... }
 */

import { UseGuards, applyDecorators } from '@nestjs/common';
import { SecureAuthGuard } from '../../security/guards/secure-auth.guard';
import { MembershipGuard } from '../guards/membership.guard';
import { TenantIsolationGuard } from '../../common/guards/tenant-isolation.guard';
import { DepartmentScopeGuard } from '../guards/department-scope.guard';
import { RoleBasedGuard } from '../../security/guards/role-based.guard';

/**
 * 🛡️ UseStaffGuards - Pile complète de guards pour les endpoints staff-based.
 *
 * Applique dans l'ordre :
 * 1. SecureAuthGuard - Vérifie que l'Identity est authentifiée
 * 2. MembershipGuard - Vérifie que le membership est ACTIVE
 * 3. TenantIsolationGuard - Garantit l'isolation cross-tenant
 * 4. DepartmentScopeGuard - Applique la portée départementale
 * 5. RoleBasedGuard - Vérifie les rôles via @RequiredRoles()
 *
 * À utiliser sur TOUS les controllers qui manipulent des données staff/patients/cliniques.
 */
export function UseStaffGuards() {
  return applyDecorators(
    UseGuards(
      SecureAuthGuard,
      MembershipGuard,
      TenantIsolationGuard,
      DepartmentScopeGuard,
      RoleBasedGuard,
    ),
  );
}

/**
 * 🔓 UseStaffGuardsWithoutRoles - Pile sans RoleBasedGuard.
 *
 * À utiliser quand :
 * - Vous voulez garder la sécurité (auth + tenant) mais pas la vérification de rôle
 * - Exemple : endpoints publics ou self-only
 *
 * ⚠️ À utiliser avec parcimonie (cas exceptionnels).
 */
export function UseStaffGuardsWithoutRoles() {
  return applyDecorators(
    UseGuards(
      SecureAuthGuard,
      MembershipGuard,
      TenantIsolationGuard,
      DepartmentScopeGuard,
    ),
  );
}

/**
 * 🔐 UseStaffGuardsMinimal - Pile minimale.
 *
 * À utiliser pour :
 * - Routes de profil utilisateur (self-only)
 * - Routes de notification personnelle
 * - Endpoints où la vérification de rôle est faite manuellement
 *
 * ⚠️ À utiliser avec prudence (authentification + tenant garantis).
 */
export function UseStaffGuardsMinimal() {
  return applyDecorators(
    UseGuards(
      SecureAuthGuard,
      MembershipGuard,
      TenantIsolationGuard,
    ),
  );
}
