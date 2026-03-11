import { Controller, Get, Post, Patch, Delete, UseGuards } from '@nestjs/common';
import { 
  RequirePermissions,
  RequirePermission,
  ReadOnlyAccess,
  MedicalAccess,
  NurseAccess,
  AdminAccess,
  RequireOwnership,
  StructureOnly,
  ConditionalPermission
} from '../decorators/permissions.decorator';
import { PermissionsGuard } from '../guards/permissions.guard';
import { Permission, ResourceType } from '../permissions.constants';

/**
 * 🎯 EXEMPLES D'UTILISATION DU SYSTÈME DE PERMISSIONS
 * 
 * Ce fichier montre comment utiliser le nouveau système de permissions centralisé
 */

@Controller('exemples-permissions')
@UseGuards(PermissionsGuard) // Appliquer le guard sur tout le contrôleur
export class ExemplesPermissionsController {

  // ✨ 1. DÉCORATEUR BASIQUE - Permission simple
  @Get('patients')
  @RequirePermission(ResourceType.PATIENT, Permission.READ)
  async getPatients() {
    // Accessible aux: MEDECIN, SECRETAIRE, INFIRMIER, ADMIN_LOCAL
    return { message: 'Liste des patients' };
  }

  // ✨ 2. DÉCORATEUR MULTIPLE - Plusieurs permissions
  @Post('patients')
  @RequirePermissions(ResourceType.PATIENT, Permission.CREATE, Permission.VALIDATE)
  async createPatient() {
    // Nécessite CREATE + VALIDATE
    // Seuls les médecins ont les deux permissions
    return { message: 'Patient créé' };
  }

  // ✨ 3. DÉCORATEURS SÉMANTIQUES - Accès par rôle
  @Get('consultations')
  @ReadOnlyAccess(ResourceType.CONSULTATION)
  async getConsultations() {
    // Lecture seule - MEDECIN, INFIRMIER, ADMIN_LOCAL
    return { message: 'Consultations en lecture seule' };
  }

  @Post('consultations')
  @MedicalAccess(ResourceType.CONSULTATION)
  async createConsultation() {
    // Accès médical complet (CREATE, READ, UPDATE, VALIDATE)
    // Seuls les MEDECIN
    return { message: 'Consultation créée' };
  }

  @Post('observations')
  @NurseAccess(ResourceType.NURSE_OBSERVATION)
  async createObservation() {
    // Accès infirmier (CREATE, READ, UPDATE, ADMINISTER)
    // INFIRMIER principalement
    return { message: 'Observation créée' };
  }

  @Get('dashboard')
  @AdminAccess(ResourceType.DASHBOARD)
  async getDashboard() {
    // Accès admin (MANAGE_STAFF, MANAGE_STRUCTURE, VIEW_STATISTICS)
    // Seuls ADMIN_LOCAL
    return { message: 'Dashboard administrateur' };
  }

  // ✨ 4. PERMISSIONS AVEC CONTEXTE - Propriété
  @Patch('consultations/:id')
  @RequireOwnership(ResourceType.CONSULTATION, Permission.UPDATE)
  async updateMyConsultation() {
    // Seul le propriétaire peut modifier (+ rôles autorisés)
    return { message: 'Consultation mise à jour' };
  }

  // ✨ 5. PERMISSIONS AVEC CONTEXTE - Structure
  @Get('patients/structure-only')
  @StructureOnly(ResourceType.PATIENT, Permission.READ)
  async getPatientsOfMyStructure() {
    // Limité aux patients de la même structure
    return { message: 'Patients de ma structure' };
  }

  // ✨ 6. PERMISSIONS CONDITIONNELLES
  @Delete('patients/:id')
  @ConditionalPermission(ResourceType.PATIENT, Permission.DELETE, ['isActive', 'hasNoOngoingTreatment'])
  async deletePatient() {
    // Suppression avec conditions métier spécifiques
    return { message: 'Patient supprimé' };
  }

  // ✨ 7. COMBINAISON AVANCÉE
  @Post('prescriptions')
  @RequirePermissions(
    ResourceType.PRESCRIPTION, 
    Permission.CREATE, 
    Permission.PRESCRIBE
  )
  async createPrescription() {
    // Nécessite CREATE + PRESCRIBE (seuls MEDECIN ont les deux)
    return { message: 'Prescription créée' };
  }
}

/**
 * 🔧 EXEMPLE D'UTILISATION PROGRAMMATIQUE DU SERVICE
 */
export class ExempleServiceUtilisation {
  constructor(private permissionsService: any) {}

  async checkUserPermissions(staffContext: any) {
    // Vérification simple
    const canRead = this.permissionsService.hasPermission(
      staffContext,
      ResourceType.PATIENT,
      Permission.READ
    );

    // Vérifications multiples
    const canManageConsultations = this.permissionsService.hasMultiplePermissions(
      staffContext,
      ResourceType.CONSULTATION,
      [Permission.CREATE, Permission.UPDATE, Permission.VALIDATE],
      true // toutes requises
    );

    // Permissions complexes
    const hasFullMedicalAccess = this.permissionsService.hasComplexPermission(
      staffContext,
      ResourceType.CONSULTATION,
      'FULL_MEDICAL_ACCESS'
    );

    // Rapport complet
    const report = this.permissionsService.generatePermissionReport(staffContext);

    return {
      canRead: canRead.allowed,
      canManageConsultations: canManageConsultations.allowed,
      hasFullMedicalAccess: hasFullMedicalAccess.allowed,
      fullReport: report
    };
  }

  async enforceStrictPermission(staffContext: any) {
    try {
      // Lance une exception si permission refusée
      this.permissionsService.enforcePermission(
        staffContext,
        ResourceType.CONSULTATION,
        Permission.CREATE
      );
      
      // Code métier ici...
      return { success: true };
      
    } catch (error) {
      // ForbiddenException lancée automatiquement
      throw error;
    }
  }
} 