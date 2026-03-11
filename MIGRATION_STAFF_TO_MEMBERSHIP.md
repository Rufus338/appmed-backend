# Migration Staff → StaffMembership (UUID)

## 📋 Vue d'ensemble

Ce document répertorie tous les modules qui utilisent encore l'ancien système `Staff` (ID numérique) et doivent être migrés vers `StaffMembership` (UUID).

## ✅ Module déjà migré

### 1. Consultation
- ✅ `medecinId` (number) → `medecinMembershipId` (UUID)
- ✅ `createdByStaffId` (number) → `createdByMembershipId` (UUID)
- ✅ Migration créée: `1737600000000-MigrateConsultationToMembershipId.ts`

---

## 🔄 Modules à migrer

### 2. Hospitalization (`src/hospitalization/hospitalization.entity.ts`)

**Colonnes à migrer:**
- `responsibleDoctor` (ManyToOne Staff) → `responsibleDoctorMembership` (ManyToOne StaffMembership)
- `responsibleDoctorId` (number) → `responsibleDoctorMembershipId` (UUID)
- `createdByStaffId` (number) → `createdByMembershipId` (UUID)

**Fichiers à modifier:**
- `src/hospitalization/hospitalization.entity.ts`
- `src/hospitalization/dto/create-hospitalization.dto.ts`
- `src/hospitalization/hospitalization.controller.ts`
- `src/hospitalization/hospitalization.service.ts`

**Migration:** `1737700000000-MigrateHospitalizationToMembershipId.ts`

---

### 3. Ordonnance (`src/ordonnance/ordonnance.entity.ts`)

**Colonnes à migrer:**
- `validatedBy` (ManyToOne Staff) → `validatedByMembership` (ManyToOne StaffMembership)
- `validatedById` (number) → `validatedByMembershipId` (UUID)
- `createdByStaffId` (number) → `createdByMembershipId` (UUID)

**Fichiers à modifier:**
- `src/ordonnance/ordonnance.entity.ts`
- `src/ordonnance/dto/create-ordonnance.dto.ts` (si applicable)
- `src/ordonnance/ordonnance.controller.ts`
- `src/ordonnance/ordonnance.service.ts`

**Migration:** `1737800000000-MigrateOrdonnanceToMembershipId.ts`

---

### 4. Examens (`src/examens/examens.entity.ts`)

**Colonnes à migrer:**
- `prescripteur` (ManyToOne Staff) → `prescripteurMembership` (ManyToOne StaffMembership)
- `prescripteurId` (number) → `prescripteurMembershipId` (UUID)
- `technicien` (ManyToOne Staff) → `technicienMembership` (ManyToOne StaffMembership)
- `technicienId` (number) → `technicienMembershipId` (UUID)
- `validatedBy` (ManyToOne Staff) → `validatedByMembership` (ManyToOne StaffMembership)
- `validatedById` (number) → `validatedByMembershipId` (UUID)
- `createdByStaffId` (number) → `createdByMembershipId` (UUID)

**Fichiers à modifier:**
- `src/examens/examens.entity.ts`
- `src/examens/dto/create-examen.dto.ts`
- `src/examens/examens.controller.ts`
- `src/examens/examens.service.ts`

**Migration:** `1737900000000-MigrateExamensToMembershipId.ts`

---

### 5. HospitalizationFollowUp (`src/hospitalization/hospitalization-followup.entity.ts`)

**Colonnes à migrer:**
- `staff` (ManyToOne Staff) → `staffMembership` (ManyToOne StaffMembership)
- `staffId` (number) → `staffMembershipId` (UUID)
- `createdByStaffId` (number) → `createdByMembershipId` (UUID)

**Fichiers à modifier:**
- `src/hospitalization/hospitalization-followup.entity.ts`
- `src/hospitalization/dto/create-followup.dto.ts`
- `src/hospitalization/followup.controller.ts`
- `src/hospitalization/followup.service.ts`

**Migration:** `1738000000000-MigrateFollowupToMembershipId.ts`

---

## 📝 Plan de migration

### Phase 1: Consultation ✅
- [x] Entité modifiée
- [x] DTO modifié
- [x] Controller modifié
- [x] Service modifié
- [x] Migration créée
- [ ] Migration exécutée

### Phase 2: Hospitalization
- [ ] Entité modifiée
- [ ] DTO modifié
- [ ] Controller modifié
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 3: Ordonnance
- [ ] Entité modifiée
- [ ] DTO modifié
- [ ] Controller modifié
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 4: Examens
- [ ] Entité modifiée
- [ ] DTO modifié
- [ ] Controller modifié
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 5: Followup
- [ ] Entité modifiée
- [ ] DTO modifié
- [ ] Controller modifié
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 6: ActeChirurgical
- [ ] Entité modifiée
- [ ] DTO modifié
- [ ] Controller modifié
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 7: Notification
- [ ] Entité modifiée
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 8: Audit
- [ ] Entité modifiée (supprimer staffId, utiliser uniquement membershipId)
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 9: Schedule
- [ ] Entités modifiées
- [ ] Services modifiés
- [ ] DTOs modifiés
- [ ] Migration créée
- [ ] Migration exécutée

### Phase 10: Appointment
- [ ] Entité modifiée (si existe)
- [ ] Controller modifié (supprimer conversion legacy)
- [ ] Service modifié
- [ ] Migration créée
- [ ] Migration exécutée

---

### 6. ActeChirurgical (`src/acte-chirurgical/acte-chirurgical.entity.ts`)

**Colonnes à migrer:**
- `chirurgienId` (number) → `chirurgienMembershipId` (UUID)
- `assistantIds` (number[]) → `assistantMembershipIds` (UUID[])
- `anesthesisteIds` (number[]) → `anesthesisteMembershipIds` (UUID[])
- `validatedBy` (ManyToOne Staff) → `validatedByMembership` (ManyToOne StaffMembership)
- `validatedById` (number) → `validatedByMembershipId` (UUID)
- `medecin` (ManyToOne Staff) → `medecinMembership` (ManyToOne StaffMembership)
- `medecinId` (number) → `medecinMembershipId` (UUID)
- `createdByStaffId` (number) → `createdByMembershipId` (UUID)

**Fichiers à modifier:**
- `src/acte-chirurgical/acte-chirurgical.entity.ts`
- `src/acte-chirurgical/dto/create-acte-chirurgical.dto.ts` (si existe)
- `src/acte-chirurgical/acte-chirurgical.controller.ts`
- `src/acte-chirurgical/acte-chirurgical.service.ts`

**Migration:** `1738100000000-MigrateActeChirurgicalToMembershipId.ts`

---

### 7. Notification (`src/notification/notification.entity.ts`)

**Colonnes à migrer:**
- `staffId` (number) → `membershipId` (UUID)

**Fichiers à modifier:**
- `src/notification/notification.entity.ts`
- `src/notification/notification.service.ts` (méthodes qui utilisent staffId)

**Migration:** `1738200000000-MigrateNotificationToMembershipId.ts`

---

### 8. Audit (`src/audit/audit.entity.ts`)

**Note:** L'entité Audit a déjà `membershipId` (UUID) et `identityId` (UUID). Il faut:
- Supprimer `staffId` (number) et la relation `staff` (ManyToOne Staff)
- Utiliser uniquement `membershipId` pour l'audit

**Colonnes à supprimer:**
- `staffId` (number)
- `staff` (ManyToOne Staff)

**Fichiers à modifier:**
- `src/audit/audit.entity.ts`
- `src/audit/audit.service.ts` (utiliser membershipId au lieu de staffId)

**Migration:** `1738300000000-MigrateAuditToMembershipId.ts` (suppression de staffId)

---

### 9. Schedule (`src/schedule/`)

**Colonnes à migrer:**
- `createdByStaffId` (number) → `createdByMembershipId` (UUID)
- `staffId` dans les collaborateurs → `membershipId` (UUID)

**Fichiers à modifier:**
- `src/schedule/periodic/entities/periodic-schedule.entity.ts`
- `src/schedule/periodic/services/periodic-schedule.service.ts`
- DTOs et controllers associés

**Migration:** `1738400000000-MigrateScheduleToMembershipId.ts`

---

### 10. Appointment (`src/appointment/`)

**Note:** Ce module semble déjà utiliser `StaffIdentityMapping` pour convertir, mais devrait être migré pour utiliser directement `membershipId`.

**Colonnes à migrer:**
- `staffId` (number) → `membershipId` (UUID)

**Fichiers à modifier:**
- `src/appointment/appointment.entity.ts` (si existe)
- `src/appointment/appointment.controller.ts`
- `src/appointment/appointment.service.ts`

**Migration:** `1738500000000-MigrateAppointmentToMembershipId.ts`

---

## ⚠️ Notes importantes

1. **Ordre de migration:** Les migrations doivent être exécutées dans l'ordre car certains modules dépendent d'autres (ex: Ordonnance dépend de Consultation).

2. **Données existantes:** Toutes les migrations utilisent `staff_identity_mapping` pour convertir les IDs legacy en UUID.

3. **Tests:** Après chaque migration, exécuter les tests pour valider le fonctionnement.

4. **Rollback:** Chaque migration inclut une méthode `down()` pour rollback si nécessaire.
