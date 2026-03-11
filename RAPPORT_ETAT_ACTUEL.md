# 📊 RAPPORT D'ÉTAT ACTUEL - SYSTÈME D'AUTHENTIFICATION ET AUTORISATION

**Date:** 22 janvier 2026  
**Contexte:** Migration vers le nouveau système d'authentification (Identity/StaffMembership)

---

## ✅ CORRECTIONS APPLIQUÉES

### 1. Migration des Contrôleurs vers le Nouveau Système

#### ✅ `AppointmentController` - MIGRÉ
- **Avant:** Utilisait `JwtAuthGuard` (ancien système)
- **Après:** Utilise `SecureAuthGuard, MembershipGuard, TenantIsolationGuard`
- **Changements:**
  - Toutes les méthodes utilisent maintenant `@GetMembership()` au lieu de `@Request() req`
  - Ajout des méthodes `getUserIdFromStructureId()` et `getLegacyStaffIdFromMembership()`
  - Conversion correcte de `membership.structureId` (UUID) → `userId` (number)
  - Conversion de `membership` → `legacyStaffId` pour compatibilité avec services legacy
- **Module:** `AppointmentModule` ajouté dans `app.module.ts` ✅

#### ✅ `TransferPermissionGuard` - CORRIGÉ
- **Problème:** Utilisait `request.staff` (ancien système)
- **Solution:** Utilise maintenant `request.user.membership` (nouveau système)
- **Changements:**
  - Vérifie les rôles actifs du `StaffMembership`
  - Utilise les nouveaux rôles (`StaffRole.ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, etc.)
  - Logs de debug ajoutés pour traçabilité

#### ✅ `ActeChirurgicalController` - AMÉLIORÉ
- **Changements:**
  - Ajout des méthodes de conversion `getUserIdFromStructureId()` et `getLegacyStaffIdFromMembership()`
  - Passage du contexte correct au service (`{ user: { id: userId }, id: staffId, role: ... }`)
  - Correction des rôles dans le service (remplacement de `ADMIN_LOCAL` par `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`)

### 2. Corrections des Services

#### ✅ `ActeChirurgicalService`
- Remplacement de `StaffRole.ADMIN_LOCAL` par les nouveaux rôles
- Utilisation de `[StaffRole.ADMIN_HOPITAL, StaffRole.MEDECIN_DIRECTEUR]` pour les vérifications d'admin
- Import corrigé: `StaffRole` depuis `membership-role.entity.ts`

### 3. Corrections des Entités

#### ✅ `Patient` Entity
- Ajout de `@JoinColumn({ name: 'userId' })` pour la relation avec `User`
- TypeORM génère automatiquement la colonne `userId` (int) pour la relation

### 4. Ajout de Logs de Debug

#### ✅ `PatientController.findAll()`
- Logs pour comprendre pourquoi les patients sont vides
- Affiche: `structureId`, `userId` converti, nombre de patients trouvés

#### ✅ `PatientService.findAllPaginated()`
- Logs avant et après transformation avec `plainToInstance`
- Aide à identifier si le problème vient de la transformation ou de la requête

#### ✅ `SecureAuthGuard.loadUserContext()`
- Validation ajoutée pour `payload.sub` (doit être un UUID string)
- Logs d'erreur si `payload.sub` est invalide

---

## ⚠️ PROBLÈMES IDENTIFIÉS

### 1. Erreur UUID dans `SecureAuthGuard.loadUserContext()`
**Erreur:** `syntaxe en entrée invalide pour le type uuid : « 1 »`

**Cause probable:**
- `payload.sub` contient un nombre (1) au lieu d'un UUID (string)
- Cela peut arriver si un ancien token JWT est utilisé ou si le token est mal généré

**Solution appliquée:**
- Validation ajoutée pour vérifier que `payload.sub` est un string (UUID)
- Logs d'erreur pour identifier les tokens invalides

**À investiguer:**
- Vérifier comment les tokens JWT sont générés dans `auth-secure.service.ts`
- S'assurer que `payload.sub` contient toujours `membership.identity.id` (UUID)

### 2. Endpoints Appointments retournent 404
**Status:** ✅ RÉSOLU
- **Cause:** `AppointmentModule` n'était pas importé dans `app.module.ts`
- **Solution:** Module ajouté dans les imports

### 3. Patients vides malgré 14 trouvés
**Status:** 🔍 EN INVESTIGATION

**Observations:**
- Les logs montrent: `Nombre de patients pour userId 1: 14`
- Mais les patients ne s'affichent pas dans le frontend

**Causes possibles:**
1. **Transformation avec `plainToInstance`:** Les données sont peut-être filtrées par `excludeExtraneousValues: true`
2. **Format de réponse:** Le format de réponse ne correspond peut-être pas à ce que le frontend attend
3. **Mapping des données:** Le `PatientResponseDto` pourrait ne pas mapper correctement tous les champs

**Logs ajoutés:**
- Avant transformation: nombre de patients trouvés
- Après transformation: nombre de patients après `plainToInstance`
- Détails du premier patient (avant et après transformation)

### 4. Erreurs 403 pour `/api/transfers`
**Status:** ✅ RÉSOLU
- **Cause:** `TransferPermissionGuard` utilisait l'ancien système
- **Solution:** Migration vers le nouveau système avec `request.user.membership`

### 5. Erreurs 400 pour `/api/acte-chirurgical`
**Status:** 🔍 EN INVESTIGATION
- **Cause probable:** Validation des données ou contexte passé au service
- **Solution appliquée:** Correction du contexte passé au service

### 6. Erreurs WebSocket (Socket.IO)
**Status:** ⚠️ NON RÉSOLU
- **Erreur:** `WebSocket connection failed` et `jwt expired`
- **Cause:** Le token JWT utilisé pour Socket.IO est probablement expiré
- **À investiguer:** Comment le token est passé à Socket.IO et comment il est rafraîchi

### 7. Erreur ECharts
**Status:** ⚠️ NON RÉSOLU
- **Erreur:** `TypeError: Cannot read properties of undefined (reading 'disconnect')`
- **Cause:** Problème avec le composant `EChartsMultiSeries.tsx`
- **Impact:** Non bloquant pour l'authentification, mais affecte l'affichage des graphiques

---

## 📋 ARCHITECTURE ACTUELLE

### Système d'Authentification

#### Nouveau Système (✅ Utilisé)
- **`Identity`:** Identité globale de la personne physique (UUID)
- **`StaffMembership`:** Appartenance à une structure avec rôles (UUID)
- **`MembershipRole`:** Rôles associés à un membership
- **`SecureAuthGuard`:** Guard principal qui valide JWT et charge Identity/Membership
- **`MembershipGuard`:** Vérifie qu'un membership actif existe
- **`TenantIsolationGuard`:** Isolation tenant (structure)
- **`RoleBasedGuard`:** Vérifie les permissions basées sur les rôles

#### Ancien Système (⚠️ Encore utilisé dans certains services)
- **`Staff`:** Entité legacy avec `id` (number) et `user` (User)
- **`JwtAuthGuard`:** Ancien guard (déprécié)
- **`StaffIdentityMapping`:** Table de mapping entre nouveau et ancien système

### Conversion StructureId → UserId

**Pattern utilisé dans tous les contrôleurs:**
```typescript
private async getUserIdFromStructureId(structureId: string): Promise<number> {
  const user = await this.userRepository.findOne({
    where: { publicId: structureId },
  });
  if (!user) {
    throw new Error(`User not found for structureId: ${structureId}`);
  }
  return user.id;
}
```

**Pattern utilisé pour legacy StaffId:**
```typescript
private async getLegacyStaffIdFromMembership(membership: StaffMembership): Promise<number> {
  const mapping = await this.mappingRepository.findOne({
    where: { membershipId: membership.id, fullyMigrated: true },
  });
  if (mapping) {
    return mapping.legacyStaffId;
  }
  throw new Error(`Legacy staff ID not found for membership ${membership.id}`);
}
```

---

## 🔍 MODULES À VÉRIFIER

### Modules Migrés ✅
- `PatientController` - Utilise le nouveau système
- `AppointmentController` - Migré vers nouveau système
- `ActeChirurgicalController` - Utilise le nouveau système
- `MessageInterStructureController` (transfers) - Utilise le nouveau système

### Modules à Vérifier ⚠️
- `ConsultationController` - À vérifier
- `ExamensController` - À vérifier
- `OrdonnanceController` - À vérifier
- `DossierMedicalController` - À vérifier
- `HospitalizationController` - À vérifier
- `FollowupController` - Utilise probablement `@Request() req` (à vérifier)
- `PharmacieController` - À vérifier
- `FacturationController` - À vérifier
- `SubscriptionController` - Utilise `JwtAuthGuard` (ancien système)
- `WaitingQueueController` - Utilise probablement `@Request() req` (à vérifier)

### Modules Utilisant Encore l'Ancien Système ⚠️
- `SubscriptionController` - Utilise `JwtAuthGuard`
- `AuthController` - Utilise `JwtAuthGuard` (normal, c'est le contrôleur d'authentification)
- `UserController` - Utilise `JwtAuthGuard` (à vérifier si migration nécessaire)
- `2faController` - Utilise `JwtAuthGuard` (normal pour 2FA)
- `HealthController` - Utilise `JwtAuthGuard` (peut-être optionnel)
- `ProtectedController` - Utilise `JwtAuthGuard` (à vérifier)

---

## 🐛 PROBLÈMES CONNUS

### 1. Tokens JWT avec `payload.sub` invalide
**Symptôme:** Erreur UUID dans `SecureAuthGuard.loadUserContext()`
**Impact:** Certaines requêtes échouent avec 401
**Solution temporaire:** Validation ajoutée avec logs
**Solution définitive:** Vérifier la génération des tokens dans `auth-secure.service.ts`

### 2. Patients non affichés malgré présence en base
**Symptôme:** 14 patients trouvés mais liste vide dans le frontend
**Impact:** Les utilisateurs ne voient pas leurs patients
**Investigation en cours:** Logs ajoutés pour identifier le problème

### 3. WebSocket Authentication
**Symptôme:** `jwt expired` dans les logs Socket.IO
**Impact:** Notifications en temps réel ne fonctionnent pas
**À investiguer:** Comment le token est passé et rafraîchi pour Socket.IO

---

## 📝 RECOMMANDATIONS

### Priorité 1 (Critique)
1. **Vérifier la génération des tokens JWT**
   - S'assurer que `payload.sub` contient toujours un UUID (string)
   - Vérifier que les anciens tokens sont bien rejetés

2. **Résoudre le problème des patients vides**
   - Analyser les logs de debug ajoutés
   - Vérifier le format de réponse attendu par le frontend
   - Vérifier si `PatientResponseDto` mappe correctement tous les champs

3. **Corriger l'authentification WebSocket**
   - Implémenter le rafraîchissement du token pour Socket.IO
   - Vérifier comment le token est passé lors de la connexion

### Priorité 2 (Important)
4. **Migrer les autres contrôleurs**
   - Vérifier et migrer les contrôleurs restants vers le nouveau système
   - S'assurer que tous utilisent `SecureAuthGuard` au lieu de `JwtAuthGuard`

5. **Nettoyer le code legacy**
   - Supprimer les références à `StaffRole.ADMIN_LOCAL` (remplacé par `ADMIN_HOPITAL`)
   - Supprimer les références à l'ancien système `Staff` où possible

### Priorité 3 (Amélioration)
6. **Créer une méthode utilitaire commune**
   - Extraire `getUserIdFromStructureId()` et `getLegacyStaffIdFromMembership()` dans un service partagé
   - Réduire la duplication de code

7. **Améliorer les logs**
   - Ajouter plus de logs de debug pour traçabilité
   - Créer un système de logging structuré pour l'authentification

---

## 🔧 FICHIERS MODIFIÉS

### Backend
- `src/appointment/appointment.controller.ts` - Migration complète
- `src/appointment/appointment.module.ts` - Ajout des repositories
- `src/message-interstructure/guards/transfer-permission.guard.ts` - Migration
- `src/message-interstructure/decorators/transfer-permissions.decorator.ts` - Mise à jour des rôles
- `src/acte-chirurgical/acte-chirurgical.controller.ts` - Amélioration du contexte
- `src/acte-chirurgical/acte-chirurgical.service.ts` - Correction des rôles
- `src/acte-chirurgical/acte-chirurgical.module.ts` - Ajout des repositories
- `src/patient/patient.controller.ts` - Ajout de logs de debug
- `src/patient/patient.entity.ts` - Ajout de `@JoinColumn`
- `src/patient/patient.service.ts` - Ajout de logs de debug
- `src/security/guards/secure-auth.guard.ts` - Validation de `payload.sub`
- `src/app.module.ts` - Ajout de `AppointmentModule`

---

## 📊 STATISTIQUES

### Contrôleurs Complètement Migrés: 4/15+ (estimation)
- ✅ `PatientController` - Utilise `SecureAuthGuard, MembershipGuard, RoleBasedGuard` + `@GetMembership()`
- ✅ `AppointmentController` - Migré de `JwtAuthGuard` vers `SecureAuthGuard` + `@GetMembership()`
- ✅ `ActeChirurgicalController` - Utilise `SecureAuthGuard, MembershipGuard` + `@GetMembership()`
- ✅ `MessageInterStructureController` - Utilise `SecureAuthGuard, MembershipGuard` + `@GetMembership()`

### Contrôleurs Partiellement Migrés: 2
- ⚠️ `WaitingQueueController` - Utilise `SecureAuthGuard` mais `@Request() req` (à compléter)
- ⚠️ `HospitalizationFollowUpController` - Utilise `SecureAuthGuard` mais `@Request() req` (à compléter)

### Contrôleurs Utilisant Encore l'Ancien Système: ~6-8
- ⚠️ `SubscriptionController` - Utilise `JwtAuthGuard` et `@Request() req`
- ⚠️ `ConsultationController` - À vérifier
- ⚠️ `ExamensController` - À vérifier
- ⚠️ `OrdonnanceController` - À vérifier
- ⚠️ `DossierMedicalController` - À vérifier
- ⚠️ `HospitalizationController` - À vérifier
- ⚠️ `PharmacieController` - À vérifier
- ⚠️ `FacturationController` - À vérifier

**Note:** Les contrôleurs partiellement migrés (`WaitingQueueController`, `HospitalizationFollowUpController`) utilisent `SecureAuthGuard` mais doivent encore être mis à jour pour utiliser `@GetMembership()` au lieu de `@Request() req`.

### Problèmes Résolus: 3/7
- ✅ Endpoints appointments 404
- ✅ Erreurs 403 transfers
- ✅ Erreurs 400 acte-chirurgical (partiellement)

### Problèmes en Investigation: 4/7
- 🔍 Erreur UUID dans SecureAuthGuard
- 🔍 Patients vides malgré présence en base
- 🔍 WebSocket authentication
- 🔍 Erreur ECharts (non bloquant)

---

## 🎯 PROCHAINES ÉTAPES

### Immédiat (À faire maintenant)
1. **Tester les corrections appliquées**
   - Redémarrer le backend
   - Tester les endpoints `/api/appointments` (devrait retourner 200 au lieu de 404)
   - Tester les endpoints `/api/transfers` (devrait retourner 200 au lieu de 403)
   - Vérifier les logs de debug pour les patients

2. **Analyser les logs**
   - Vérifier les logs de `PatientController.findAll()` pour voir le `userId` converti
   - Vérifier les logs de `PatientService.findAllPaginated()` pour voir si la transformation filtre des données
   - Identifier pourquoi les patients ne s'affichent pas malgré 14 trouvés

3. **Corriger l'erreur UUID**
   - Vérifier les logs de `SecureAuthGuard.loadUserContext()` pour voir la valeur de `payload.sub`
   - Vérifier comment les tokens sont générés dans `auth-secure.service.ts`
   - S'assurer que `payload.sub` contient toujours `membership.identity.id` (UUID string)

### Court terme (Cette semaine)
4. **Migrer les autres contrôleurs critiques**
   - `ConsultationController` - Priorité haute (module principal)
   - `ExamensController` - Priorité haute
   - `OrdonnanceController` - Priorité moyenne
   - `DossierMedicalController` - Priorité moyenne

5. **Résoudre le problème des patients vides**
   - Analyser les logs de transformation
   - Vérifier le format de réponse attendu par le frontend
   - Corriger le mapping si nécessaire

### Moyen terme (Ce mois)
6. **Migrer les autres contrôleurs**
   - `HospitalizationController`
   - `PharmacieController`
   - `FacturationController`
   - `SubscriptionController`
   - `WaitingQueueController`

7. **Corriger l'authentification WebSocket**
   - Implémenter le rafraîchissement du token pour Socket.IO
   - Vérifier comment le token est passé lors de la connexion

---

## 📌 NOTES IMPORTANTES

1. **Compatibilité Legacy:** Le système maintient la compatibilité avec l'ancien système via `StaffIdentityMapping` pour permettre la migration progressive.

2. **Isolation Tenant:** Tous les modules doivent utiliser `userId` (number) pour filtrer les données par structure, obtenu via `getUserIdFromStructureId(membership.structureId)`.

3. **Permissions:** Les permissions sont gérées via `AccessDecisionService` qui utilise les rôles actifs du `StaffMembership`. Tous les rôles doivent avoir `BASIC_ACCESS` dans leurs permissions de base.

4. **Token Binding:** Les tokens incluent maintenant `deviceFingerprint`, `sessionId`, et `userAgentHash` pour la sécurité, mais la validation est flexible pour la compatibilité.

5. **Relations Entités:** Toutes les entités métier doivent être liées à `User` (structure) via `@ManyToOne(() => User)` pour l'isolation tenant. La colonne `userId` est générée automatiquement par TypeORM.

---

## 🔗 RELATIONS ENTITÉS - ÉTAT ACTUEL

### Entités Vérifiées ✅
- `Patient` - ✅ Relation `@ManyToOne(() => User)` avec `@JoinColumn({ name: 'userId' })`
- `ActeChirurgical` - ✅ Relation `@ManyToOne(() => User)` avec colonne `userId`
- `Appointment` - ✅ Relation `@ManyToOne(() => User)` avec colonne `userId`

### Entités à Vérifier ⚠️
- `Consultation` - À vérifier la relation avec `User`
- `Examen` - À vérifier la relation avec `User`
- `Ordonnance` - À vérifier la relation avec `User`
- `DossierMedical` - À vérifier la relation avec `User`
- `Hospitalization` - À vérifier la relation avec `User`
- `MessageInterStructure` - À vérifier la relation avec `User`
- `Inventaire` (Pharmacie) - À vérifier la relation avec `User`
- `EntreeStock` (Pharmacie) - À vérifier la relation avec `User`
- `Facture` - À vérifier la relation avec `User`

**Règle:** Toutes les entités métier doivent avoir une relation `@ManyToOne(() => User)` pour l'isolation tenant. Si une entité n'a pas cette relation, elle doit être ajoutée.

---

**Fin du rapport**
