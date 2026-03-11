// src/common/permissions/staff-permissions.service.ts
// ✅ ÉLEVÉ #36: Service centralisé pour les permissions staff
import { Injectable } from '@nestjs/common';
import { Staff, StaffRole } from '../../staff/staff.entity';

@Injectable()
export class StaffPermissionsService {
  /**
   * Vérifie si le staff peut gérer d'autres membres du staff
   */
  canManageStaff(staff: Staff): boolean {
    return staff.role === StaffRole.ADMIN_LOCAL || staff.role === StaffRole.ADMIN_GLOBAL;
  }

  /**
   * Vérifie si le staff peut voir tous les patients
   */
  canViewAllPatients(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.INFIRMIER,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut éditer les consultations
   */
  canEditConsultations(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut créer des consultations
   */
  canCreateConsultations(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut prescrire des médicaments
   */
  canPrescribe(staff: Staff): boolean {
    return staff.role === StaffRole.MEDECIN;
  }

  /**
   * Vérifie si le staff peut dispenser des médicaments
   */
  canDispense(staff: Staff): boolean {
    return [
      StaffRole.PHARMACIEN,
      StaffRole.INFIRMIER,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut gérer le stock
   */
  canManageStock(staff: Staff): boolean {
    return [
      StaffRole.PHARMACIEN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
      StaffRole.SECRETAIRE,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut accéder aux données financières
   */
  canAccessFinancialData(staff: Staff): boolean {
    return [
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
      StaffRole.SECRETAIRE,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut transférer des patients
   */
  canTransferPatients(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  /**
   * Vérifie si le staff peut accéder aux données d'un autre tenant
   * Toujours false pour l'isolation multi-tenant
   */
  canAccessCrossTenant(staff: Staff): boolean {
    // Seuls les ADMIN_GLOBAL peuvent potentiellement accéder cross-tenant
    // Mais même eux doivent spécifier explicitement le tenant
    return false;
  }

  /**
   * Vérifie si le staff peut créer des membres du staff
   */
  canCreateStaff(staff: Staff): boolean {
    return staff.role === StaffRole.ADMIN_LOCAL || staff.role === StaffRole.ADMIN_GLOBAL;
  }

  /**
   * Vérifie si le staff peut modifier des membres du staff
   */
  canModifyStaff(staff: Staff, targetStaff: Staff): boolean {
    // Un staff peut modifier son propre compte
    if (staff.id === targetStaff.id) {
      return true;
    }
    
    // Seuls les admins peuvent modifier d'autres staff
    return this.canManageStaff(staff);
  }

  /**
   * Vérifie si le staff peut supprimer des membres du staff
   */
  canDeleteStaff(staff: Staff): boolean {
    return staff.role === StaffRole.ADMIN_LOCAL || staff.role === StaffRole.ADMIN_GLOBAL;
  }
}

