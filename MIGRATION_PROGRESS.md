# 📊 Suivi de Migration Staff → StaffMembership (UUID)

**Date de début:** 23/01/2026  
**Dernière mise à jour:** 24/01/2026 — MessageInterstructure + Pharmacie complétés

## 🎯 Objectif Global
Migrer tous les modules de l'application pour utiliser `StaffMembership` (UUID) au lieu de `Staff` (ID numérique legacy).

---

## 📈 Progression Globale

**Modules totaux identifiés:** 20+  
**Modules complétés:** 10/20+  
**Pourcentage:** ~50%

### Légende
- ✅ **Complété** - Code + Migration créée
- 🔄 **En cours** - Code modifié, migration en préparation
- ⏳ **En attente** - Identifié, pas encore commencé
- ❌ **Bloqué** - Problème identifié

---

## 📋 Modules à Migrer

### Phase 1: Modules Core (Priorité Haute) ✅

#### 1. Consultation ✅
- [x] Entité modifiée
- [x] DTO modifié
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée: `1737600000000-MigrateConsultationToMembershipId.ts`
- [ ] Migration exécutée

**Colonnes migrées:**
- `medecinId` → `medecinMembershipId`
- `createdByStaffId` → `createdByMembershipId`

---

#### 2. Hospitalization ✅
- [x] Entité modifiée
- [x] DTO modifié
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée: `1737700000000-MigrateHospitalizationToMembershipId.ts`
- [ ] Migration exécutée

**Colonnes migrées:**
- `responsibleDoctorId` → `responsibleDoctorMembershipId`
- `createdByStaffId` → `createdByMembershipId`

---

### Phase 2: Modules Médicaux (Priorité Haute) ⏳

#### 3. Ordonnance ✅
- [x] Entité modifiée
- [x] DTO modifié (pas de DTO spécifique pour validatedBy)
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes à migrer:**
- `validatedById` → `validatedByMembershipId`
- `createdByStaffId` → `createdByMembershipId`

**Fichiers:**
- `src/ordonnance/ordonnance.entity.ts`
- `src/ordonnance/dto/create-ordonnance.dto.ts`
- `src/ordonnance/ordonnance.controller.ts`
- `src/ordonnance/ordonnance.service.ts`

---

#### 4. Examens ✅
- [x] Entité modifiée
- [x] DTO modifié
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes à migrer:**
- `prescripteurId` → `prescripteurMembershipId`
- `technicienId` → `technicienMembershipId`
- `validatedById` → `validatedByMembershipId`
- `createdByStaffId` → `createdByMembershipId`

**Fichiers:**
- `src/examens/examens.entity.ts`
- `src/examens/dto/create-examen.dto.ts`
- `src/examens/examens.controller.ts`
- `src/examens/examens.service.ts`

---

#### 5. HospitalizationFollowUp ✅
- [x] Entité modifiée
- [x] DTO modifié (pas de DTO spécifique)
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes à migrer:**
- `staffId` → `staffMembershipId`
- `createdByStaffId` → `createdByMembershipId`

**Fichiers:**
- `src/hospitalization/hospitalization-followup.entity.ts`
- `src/hospitalization/dto/create-followup.dto.ts`
- `src/hospitalization/followup.controller.ts`
- `src/hospitalization/followup.service.ts`

---

#### 6. ActeChirurgical ✅
- [x] Entité modifiée
- [x] DTO modifié
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes à migrer:**
- `chirurgienId` → `chirurgienMembershipId`
- `assistantIds` → `assistantMembershipIds` (array)
- `anesthesisteIds` → `anesthesisteMembershipIds` (array)
- `validatedById` → `validatedByMembershipId`
- `medecinId` → `medecinMembershipId`
- `createdByStaffId` → `createdByMembershipId`

**Fichiers:**
- `src/acte-chirurgical/acte-chirurgical.entity.ts`
- `src/acte-chirurgical/dto/create-acte-chirurgical.dto.ts`
- `src/acte-chirurgical/acte-chirurgical.controller.ts`
- `src/acte-chirurgical/acte-chirurgical.service.ts`

---

### Phase 3: Modules Système (Priorité Moyenne) ⏳

#### 7. Notification ✅
- [x] Entité modifiée
- [x] Service modifié
- [x] Controller modifié
- [x] Gateway modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes à migrer:**
- `staffId` → `membershipId`

**Fichiers:**
- `src/notification/notification.entity.ts`
- `src/notification/notification.service.ts`

---

#### 8. Audit ✅
- [x] Entité modifiée (supprimer staffId, utiliser uniquement membershipId)
- [x] Service modifié
- [x] Controller modifié
- [x] Interceptor modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes supprimées:**
- `staffId` (number)
- `staff` (ManyToOne Staff)

**Note:** L'entité a déjà `membershipId` (UUID), le legacy a été supprimé.

**Fichiers:**
- `src/audit/audit.entity.ts`
- `src/audit/audit.service.ts`
- `src/audit/audit.controller.ts`
- `src/audit/audit.interceptor.ts`

---

#### 9. Schedule ✅
- [x] Entités periodic modifiées (slots/blocs/assignations)
- [x] Services periodic modifiés (PeriodicScheduleService + ScheduleValidationService)
- [x] DTOs periodic modifiés (supervisor/staff → *MembershipId)
- [x] Controller periodic modifié (SecureAuthGuard + MembershipGuard + RequiredRoles)
- [x] Module modifié (StaffMembership + User, controller ajouté)
- [x] Migration créée (dans fichier consolidé) — PeriodicSchedule + ChangeLog + SurgicalBlockSchedule

**Colonnes migrées (principales):**
- `periodic_schedules.createdByStaffId` → `createdByMembershipId`
- `schedule_slots.supervisorId` → `supervisorMembershipId`
- `slot_staff_assignments.staffId` → `staffMembershipId`
- `bloc_assignments.supervisorId` → `supervisorMembershipId`
- `bloc_staff_assignments.staffId` → `staffMembershipId`
- `schedule_change_logs.changedByStaffId` → `changedByMembershipId`
- `surgical_block_schedules.(surgeonId|anesthesistId|...)` → `*(MembershipId)` (UUID)

**Fichiers:**
- `src/schedule/periodic/entities/periodic-schedule.entity.ts`
- `src/schedule/periodic/services/periodic-schedule.service.ts`
- `src/schedule/periodic/services/schedule-validation.service.ts`
- `src/schedule/periodic/controllers/periodic-schedule.controller.ts`
- `src/schedule/schedule.module.ts`
- `src/schedule/schedule.events.ts`
- `src/schedule/entities/surgical-block.entity.ts`
- `src/schedule/entities/schedule-change-log.entity.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`
- DTOs et controllers associés

---

#### 10. Appointment ✅
- [x] Entité modifiée
- [x] DTOs modifiés
- [x] Controller modifié (supprimer conversion legacy)
- [x] Service modifié
- [x] RecurringSchedule migré
- [x] ScheduleException migré
- [x] Migration créée (dans fichier consolidé)

**Colonnes migrées:**
- `staffId` → `staffMembershipId` (UUID)
- `confirmedByStaffId` → `confirmedByMembershipId` (UUID)
- `cancelledByStaffId` → `cancelledByMembershipId` (UUID)
- `createdByStaffId` → `createdByMembershipId` (UUID)

**Fichiers:**
- `src/appointment/appointment.entity.ts`
- `src/appointment/recurring-schedule.entity.ts`
- `src/appointment/schedule-exception.entity.ts`
- `src/appointment/dto/create-appointment.dto.ts`
- `src/appointment/dto/schedule.dto.ts`
- `src/appointment/dto/get-appointments.dto.ts`
- `src/appointment/appointment.controller.ts`
- `src/appointment/appointment.service.ts`
- `src/appointment/appointment.module.ts`

---

### Phase 4: Modules Supplémentaires Identifiés ⏳

#### 11. WaitingQueue ✅
- [x] Entité modifiée
- [x] DTOs modifiés
- [x] Controller modifié
- [x] Service modifié
- [x] Module modifié
- [x] Migration créée (dans fichier consolidé)

**Colonnes migrées:**
- `assignedStaffId` → `assignedStaffMembershipId` (UUID)

**Fichiers:**
- `src/waiting-queue/waiting-queue.entity.ts`
- `src/waiting-queue/waiting-queue.controller.ts`
- `src/waiting-queue/waiting-queue.service.ts`
- `src/waiting-queue/waiting-queue.module.ts`
- `src/waiting-queue/dto/create-waiting-queue.dto.ts`
- `src/waiting-queue/dto/update-waiting-queue-status.dto.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 12. NurseObservation ✅
- [x] Entité modifiée (Staff → StaffMembership)
- [x] Controller modifié (SecureAuthGuard + MembershipGuard + RequiredRoles)
- [x] Service modifié (nurseMembershipId + contrôles rôles)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Fichiers:**
- `src/nurse/nurse-observation.entity.ts`
- `src/nurse/nurse-observation.controller.ts`
- `src/nurse/nurse-observation.service.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 13. NurseMedicationAdministration ✅
- [x] Entité modifiée (Staff → StaffMembership)
- [x] Controller modifié (suppression mapping legacy, usage membership direct)
- [x] Service modifié (nurseMembershipId)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Fichiers:**
- `src/nurse/nurse-medication-administration.entity.ts`
- `src/nurse/nurse-medication-administration.controller.ts`
- `src/nurse/nurse-medication-administration.service.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 14. NurseAction ✅
- [x] Entité modifiée (Staff → StaffMembership + staffMembershipIdModified)
- [x] Controller modifié (suppression mapping legacy, usage membership direct)
- [x] Service modifié (staffMembershipId)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Fichiers:**
- `src/nurse/nurse-action.entity.ts`
- `src/nurse/nurse-action.controller.ts`
- `src/nurse/nurse-action.service.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 15. NurseCareSheet ✅
- [x] Controller déjà compatible (SecureAuthGuard + MembershipGuard)
- [x] Service déjà compatible (agrège actions/meds/observations)
- [ ] Migration créée (non applicable — pas d'entité DB dédiée)

**Fichiers:**
- `src/nurse/nurse-care-sheet.controller.ts`
- `src/nurse/nurse-care-sheet.service.ts`

---

#### 16. MessageInterstructure ✅
- [x] Entité modifiée (receiverStaff → receiverStaffMembershipId)
- [x] Controller modifié (suppression mapping legacy, passage membership.id)
- [x] Service modifié (receiverStaffMembership + respondedByMembershipId + lastTransferByMembershipId)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Colonnes migrées (principales):**
- `message_inter_structure.receiverStaffId` → `receiverStaffMembershipId` (UUID)
- `patient.lastTransferBy` → `lastTransferByMembershipId` (UUID) *(legacy conservé temporairement)*

**Fichiers:**
- `src/message-interstructure/message-interstructure.entity.ts`
- `src/message-interstructure/message-interstructure.controller.ts`
- `src/message-interstructure/message-interstructure.service.ts`
- `src/notification/notification.service.ts`
- `src/patient/patient.entity.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 17. Pharmacie (Dispensation, EntreeStock, SortieStock, Inventaire) ✅
- [x] Entités modifiées (Staff → StaffMembership)
- [x] Controllers modifiés (suppression mapping legacy, passage membership.id)
- [x] Services modifiés (creeParMembershipId / dispensateurMembershipId)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Colonnes migrées (principales):**
- `entree_stock.cree_par_id` → `cree_par_membership_id` (UUID)
- `sortie_stock.cree_par_id` → `cree_par_membership_id` (UUID)
- `inventaire.cree_par_id` → `cree_par_membership_id` (UUID)
- `dispensation.prescripteur_id` → `prescripteur_membership_id` (UUID)
- `dispensation.dispensateur_id` → `dispensateur_membership_id` (UUID)

**Fichiers:**
- `src/pharmacie/dispensation.entity.ts`
- `src/pharmacie/entree-stock.entity.ts`
- `src/pharmacie/sortie-stock.entity.ts`
- `src/pharmacie/inventaire.entity.ts`
- `src/pharmacie/pharmacie.controller.ts`
- `src/pharmacie/pharmacie.service.ts`
- `src/pharmacie/pharmacie.module.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 18. Facturation (Facture, Paiement, Remise) ✅
- [x] Entités modifiées (Staff → StaffMembership)
- [x] Controller modifié (suppression legacy mapping, passage membership.id)
- [x] Service modifié (creeParMembershipId / valideeParMembershipId / encaisseParMembershipId / accordeeParMembershipId)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Colonnes migrées (principales):**
- `facture.cree_par_id` → `cree_par_membership_id` (UUID)
- `facture.validee_par_id` → `validee_par_membership_id` (UUID)
- `paiement.encaisse_par_id` → `encaisse_par_membership_id` (UUID)
- `remise.accordee_par_id` → `accordee_par_membership_id` (UUID)

**Fichiers:**
- `src/facturation/facture.entity.ts`
- `src/facturation/paiement.entity.ts`
- `src/facturation/remise.entity.ts`
- `src/facturation/facturation.service.ts`
- `src/facturation/facturation.controller.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 19. Dashboard/Stats ✅
- [x] Services modifiés (suppression dépendance `Staff` legacy)
- [x] Controllers déjà compatibles (membership + guards)
- [x] Migration DB: N/A (pas de colonnes staffId)

**Fichiers:**
- `src/dashboard/dashboard.service.ts`
- `src/dashboard/dashboard.controller.ts`
- `src/dashboard/stats.service.ts`
- `src/dashboard/stats.controller.ts`
- `src/dashboard/dashboard.module.ts`

---

#### 20. Department ✅
- [x] Entité modifiée (ManyToMany `department_staff` → `staff_membership_id`)
- [x] Service modifié (Repository StaffMembership + DTO `staffMembershipIds`)
- [x] Module modifié (suppression Staff legacy)
- [x] Migration créée (dans `1738000000000-MigrateAllModulesToMembershipId.ts`)

**Colonnes migrées (principales):**
- `department_staff.staff_id` → `department_staff.staff_membership_id` (UUID) *(join table)*

**Fichiers:**
- `src/department/department.entity.ts`
- `src/department/department.controller.ts`
- `src/department/department.service.ts`
- `src/department/department.module.ts`
- `src/department/dto/create-department.dto.ts`
- `src/department/department.service.spec.ts`
- `src/migrations/1738000000000-MigrateAllModulesToMembershipId.ts`

---

#### 21. Observability ✅
- [x] Services modifiés (AuditLog → usage `membershipId` au lieu de `staffId`)
- [x] Migration DB: N/A (utilise `audit_logs.membershipId`)

**Fichiers:**
- `src/observability/observability.controller.ts`
- `src/observability/performance-monitor.service.ts`
- `src/security/monitoring/tenant-isolation-monitoring.service.ts`

---

## 📝 Notes Importantes

1. **Ordre de migration:** Les migrations doivent être exécutées dans l'ordre chronologique (timestamp).
2. **Données existantes:** Toutes les migrations utilisent `staff_identity_mapping` pour convertir les IDs legacy en UUID.
3. **Tests:** Après chaque migration, exécuter les tests pour valider le fonctionnement.
4. **Rollback:** Chaque migration inclut une méthode `down()` pour rollback si nécessaire.
5. **Migration consolidée:** Un fichier de migration consolidé sera créé pour regrouper toutes les migrations.

---

## 🔄 Prochaines Étapes

1. ✅ Consultation - TERMINÉ
2. ✅ Hospitalization - TERMINÉ
3. ✅ Ordonnance - TERMINÉ
4. ✅ Examens - TERMINÉ
5. ✅ Followup - TERMINÉ
6. ✅ ActeChirurgical - TERMINÉ
7. ✅ Notification - TERMINÉ
8. ✅ Audit - TERMINÉ
9. ✅ Appointment - TERMINÉ
10. ✅ WaitingQueue - TERMINÉ
11. ✅ Schedule - TERMINÉ
12. ✅ Nurse (Observation/Action/Medication/CareSheet) - TERMINÉ
13. ✅ MessageInterstructure - TERMINÉ
14. ✅ Pharmacie - TERMINÉ
15. ✅ Facturation - TERMINÉ
16. ✅ Dashboard/Stats - TERMINÉ
17. ✅ Department - TERMINÉ
18. ✅ Observability - TERMINÉ
19. ⏳ Autres modules identifiés...

---

**Dernière mise à jour:** 24/01/2026 - Facturation + Dashboard + Department + Observability complétés
