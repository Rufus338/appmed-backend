# Synthèse des rôles `Staff` par contrôleur

Ce document centralise, fichier par fichier, l’usage du décorateur `@RolesInternes`, des guards (`StaffGuard`, `JwtAuthGuard`, `TenantIsolationGuard`, etc.) et les permissions observées dans chaque contrôleur listé par la commande précédente. L’objectif est d’avoir une vision unique des accès par rôle `Staff` pour simplifier la revue de sécurité et l’onboarding.

## Conventions générales
- La plupart des routes utilisent `StaffGuard`, ce qui signifie que seuls des comptes `staff` authentifiés (et parfois isolés par structure via `TenantIsolationGuard`) peuvent accéder aux opérations.
- `RolesInternes` limite certaines actions à des rôles métiers précis : `ADMIN_LOCAL`, `MEDECIN`, `INFIRMIER`, `PHARMACIEN`, `SECRETAIRE`, `LABO`.
- Certains contrôleurs (ex. `AppointmentController`, `SubscriptionController`) reposent uniquement sur `JwtAuthGuard` et la présence d’un token valide sans distinction de rôle, ce qui signifie que tout `staff` authentifié peut accéder aux routes exposées.
- `MessageInterStructureController` remplace `RolesInternes` par des permissions fines (`RequireTransferPermission`) pour encadrer les transferts inter-structures.

---

### `acte-chirurgical.controller.ts`
- Guards : `StaffGuard`, `TenantIsolationGuard` + `@ApiBearerAuth`.
- Rôles par route :
  - `POST /acte-chirurgical` : création ouverte aux `MEDECIN`, `ADMIN_LOCAL`, `INFIRMIER`.
  - `GET /acte-chirurgical` / `GET /acte-chirurgical/:id` : lecture commune à `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`, `PHARMACIEN`.
  - `PATCH /:id` et `/valider` : modifications/validation réservées aux `MEDECIN`, `ADMIN_LOCAL`, `INFIRMIER`.
  - `DELETE /:id` : suppression brute exclusive à l’`ADMIN_LOCAL`.

### `appointment.controller.ts`
- Authentifié via `JwtAuthGuard` (pas de `RolesInternes`), donc tout staff (et user) avec token valide utilise les rendez-vous, les créneaux disponibles, les notifications/journaux associés.
- Opérations `create`, `findAll`, `today`, `upcoming`, `stats`, `slots`, `confirm`, `check-in`, `start`, `complete`, `cancel`, `reschedule`, `delete` accessibles sans filtre de rôle.
- Les gestionnaires de planning (`schedules`, `exceptions`) héritent du même guard : ils visent l’administratif mais tout staff connecté peut les invoquer.

### `audit.controller.ts`
- Guard `StaffGuard` + `RolesInternes`.
- `GET /audit/logs` : réservé aux `ADMIN_LOCAL`.
- `GET /audit/actions-personnelles` : `ADMIN_LOCAL`, `MEDECIN`, `INFIRMIER`, `PHARMACIEN`, `SECRETAIRE`.
- Chaque route désactive l’audit (`@SkipAudit`) pour éviter les recursions.

### `auth.controller.unified.ts`
- Endpoints publics `@Public` (`login`, `register`, `refresh`), loggués et limités par `Throttle`.
- `logout`, `profile`, `verify` utilisent `JwtAuthGuard` + `AuditService` pour tracer les actions : aucun rôle additionnel, tout staff authentifié peut consulter/fermer session.

### `consultation.controller.ts`
- Guards : `StaffGuard`, `TenantIsolationGuard`.
- Accessibilité :
  - Création (`POST`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`.
  - Liste (`GET /consultations`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`, `SECRETAIRE`, `LABO`.
  - Détails (`GET /:id`) : ajoute `PHARMACIEN` aux précédents.
  - Mise à jour (`PUT /:id`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL` via `OwnershipGuard`.
  - Suppression (`DELETE /:id`) : `MEDECIN`, `ADMIN_LOCAL`.
  - Validation (`PATCH /:id/valider`) : `MEDECIN`, `ADMIN_LOCAL`.
  - Examens & ordonnances liés (`GET /:id/examens`, `GET /:id/ordonnances`) : `MEDECIN`, `INFIRMIER`, `PHARMACIEN`, `ADMIN_LOCAL`, `SECRETAIRE`, `LABO`.

### `dashboard.controller.ts`
- Routes protégées par `StaffGuard`, `TenantIsolationGuard`.
- `vue-globale`, `hospitalisations-par-departement`, `dashboard` et `/stats` : disponibles pour `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`, `SECRETAIRE`, `LABO`, `PHARMACIEN`.
- `activite-par-role` : réservé aux `ADMIN_LOCAL` (vision consolidée).

### `department.controller.ts`
- `StaffGuard` + `RolesInternes` sur toutes les routes.
- Lecture (`GET`, `:id`, stats) : `ADMIN_LOCAL`, `MEDECIN`, `INFIRMIER`, `SECRETAIRE`.
- Ajouts/remises à zéro (`POST /seed`, `DELETE /clear`) : `ADMIN_LOCAL` uniquement.
- Statistiques `waiting-queue` : même panel (MEDECIN/INFIRMIER/ADMIN_LOCAL/SECRETAIRE).

### `dossier-medical.controller.ts`
- `StaffGuard` + `RolesInternes`.
- Création (`POST`) : `MEDECIN`.
- Lecture patient-spécifique ou globale : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`.
- Export (`GET /export`) : `MEDECIN`, `ADMIN_LOCAL`.
- Suppression (`DELETE /:id`) : `ADMIN_LOCAL`.
- `dossier-medical-alternative.controller.ts` propose un alias `GET /dossier-medical` pour les mêmes rôles (`MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`) (même service).

### `email.controller.ts`
- Pas de guard spécifique (mais le module est protégé via `ThrottlerGuard` global).
- Toute source peut appeler `send-verification`, `resend-verification`, `confirm` : aucun contrôle `StaffRole`.

### `examens.controller.ts`
- Routes `StaffGuard`, `TenantIsolationGuard`.
- Création (`POST`, `POST /follow-up`) et mise à jour : `MEDECIN`, `LABO`, `ADMIN_LOCAL` (+ `INFIRMIER` pour certaines modifications).
- Lecture/export/consultation (`GET`, `/patient/:id`, `/export`, `/consultation/:id/export`, etc.) : `MEDECIN`, `LABO`, `INFIRMIER`, `ADMIN_LOCAL`, `SECRETAIRE`, `PHARMACIEN`.
- Validation (`PUT /:id/valider`), interprétation IA (`POST /:id/interpretation-ia-contextuelle`, `PUT /:id/ia`) : `MEDECIN`, `LABO`, `ADMIN_LOCAL` (avec accès lecture IA élargi aux `INFIRMIER` + `SECRETAIRE`).
- Gestion des fichiers (`/fichiers`, `/fichiers/:fileName`, `/download`, `/ordonnance`) et suppression : accès aux mêmes rôles (avec `SECRETAIRE` en lecture/docs).
- `DELETE /:id` : `ADMIN_LOCAL`.

### `facturation.controller.ts`
- `StaffGuard`, `TenantIsolationGuard`, `RolesInternes`.
- Factures :
  - `POST /factures`: `SECRETAIRE`, `ADMIN_LOCAL`.
  - `GET /factures`, `GET /factures/:id`: `PHARMACIEN`, `MEDECIN`, `SECRETAIRE`, `ADMIN_LOCAL`.
  - `PUT /factures/:id`: ajoute `PHARMACIEN`.
  - Validation (`PATCH /factures/:id/valider`) et suppression (`DELETE`) : `ADMIN_LOCAL`.
- Génération depuis dispensation (`POST factures/dispensation/:id`), paiements (`POST /paiements`, `GET /paiements/facture/:id`), remises : `PHARMACIEN`, `SECRETAIRE`, `ADMIN_LOCAL` (remises `ADMIN_LOCAL` uniquement).
- Export PDF, tarifs, assurances, statistiques globales/répartition (`/statistiques`, `/stats/...`) : `PHARMACIEN`, `MEDECIN`, `SECRETAIRE`, `ADMIN_LOCAL` selon le cadrage (statistiques plus restrictives à `ADMIN_LOCAL`).

### `followup.controller.ts` (hospitalization follow-ups)
- `StaffGuard` sans `RolesInternes` : toute équipe médicale authentifiée peut consulter/créer/mettre à jour un suivi d’hospitalisation.
- Le seul endpoint sous `RolesInternes` est `/delete`, limité aux `ADMIN_LOCAL`.

### `hospitalization.controller.ts`
- `StaffGuard`, `TenantIsolationGuard`, `RolesInternes`.
- Lecture complète (`GET`, `:id`) : `MEDECIN`, `INFIRMIER`, `PHARMACIEN`, `ADMIN_LOCAL`, `SECRETAIRE`, `LABO`.
- Statistiques (`/stats/critiques`, `/stats/sorties-prevues`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL` (les sorties ajoutent `SECRETAIRE`).
- Création/mise à jour (`POST`, `PATCH`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`.
- Suppression (`DELETE`) : `ADMIN_LOCAL`.

### `message-interstructure.controller.ts`
- `StaffGuard` + `TransferPermissionGuard` + décorateurs `RequireTransferPermission`.
- Chaque action (lecture, création, réponse à un avis, mise à jour de statut) exige un droit spécifique (`READ_MESSAGES`, `CREATE_MESSAGE`, `RESPOND_AVIS`, `UPDATE_STATUS`) plutôt qu’un rôle global.
- Aucun `RolesInternes` utilisé ; on s’appuie sur les permissions de transfert associées aux structures.

### `notification.controller.ts`
- `StaffGuard` + `RolesInternes` pour les notifications.
- Lectures (`GET /`, `GET /unread/count`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`, `SECRETAIRE`, `LABO`.
- Mise à jour (`PATCH :id/read`, `PATCH read-all`, `DELETE :id`) : mêmes rôles.
- Autres actions (compter, supprimer) notifient le gateway WebSocket et restent limitées à ce périmètre.

### `nurse-action.controller.ts`
- `StaffGuard`, `RolesInternes`.
- `POST`, `GET`, `PATCH`, `PATCH /:id/status`, `PATCH /:id/complete` : `INFIRMIER`, `MEDECIN`, `ADMIN_LOCAL`.
- `DELETE` : `ADMIN_LOCAL`.
- En bonus, la création/log repose sur l’accès à `req.staff` ou `CurrentStaff`, la mise à jour refuse si l’ID de staff n’est pas déterminé (self guard).

### `nurse-care-sheet.controller.ts`
- `StaffGuard`, `RolesInternes`.
- Routes `GET /patient/:patientId/date/:date` et `/patient/:patientId/summary` : autorisées à `INFIRMIER`, `MEDECIN`, `ADMIN_LOCAL`.

### `nurse-medication-administration.controller.ts`
- `StaffGuard`, `RolesInternes`.
- Opérations CRUD (`POST`, `GET`, `GET :id`, `PATCH`, `DELETE`) autour des administrations : `INFIRMIER`, `MEDECIN`, `ADMIN_LOCAL`.
- Endpoints spécifiques (`/patient/:patientId/date/:date`, `/ordonnance/:ordonnanceId`) : même jeu de rôles.

### `nurse-observation.controller.ts`
- `StaffGuard`, `RolesInternes`.
- Création (`POST`, `POST /batch`), lecture (`GET`, `GET /:id`), détection (`/patient/:id/abnormal`, `/vital-signs`), mise à jour (`PATCH`), suppression (`DELETE`) : `INFIRMIER`, `MEDECIN`, `ADMIN_LOCAL` (la suppression ne concerne que `INFIRMIER` et `ADMIN_LOCAL`).

### `ordonnance.controller.ts`
- `StaffGuard`, `RolesInternes`.
- Lister (`GET`) : `MEDECIN`, `ADMIN_LOCAL`, `SECRETAIRE`, `LABO`, `INFIRMIER`, `PHARMACIEN`.
- Lecture par consultation/patient, export CSV/PDF : rôles similaires, l’export PDF ajoute `PHARMACIEN` par défaut.
- Création (`POST`, `/follow-up/:id`), mise à jour (`PATCH`), suppression (`DELETE`) : `MEDECIN`, `ADMIN_LOCAL`, `INFIRMIER` (pour la sauvegarde initiale), `PHARMACIEN` en lecture seulement.
- `GET :id/medicaments` suit la même restriction.

### `patient.controller.ts`
- `StaffGuard`, `TenantIsolationGuard`, `RolesInternes`.
- Création (`POST`) : `MEDECIN`, `SECRETAIRE`, `ADMIN_LOCAL`.
- Lecture globale (`GET` avec pagination) : `MEDECIN`, `SECRETAIRE`, `INFIRMIER`, `LABO`, `PHARMACIEN`, `ADMIN_LOCAL`.
- Détail (`GET /:id`), historique (`GET /:id/history`), statuts, statistiques, recherche avancée : même panel ou étendu (`INFIRMIER`, `LABO`, `PHARMACIEN` selon les besoins).
- Modification (`PATCH /:id`) : `MEDECIN`, `SECRETAIRE`, `ADMIN_LOCAL`.
- Archivage (`DELETE /:id`) : `ADMIN_LOCAL`.
- Transfert (`POST /:id/transfer`) : `MEDECIN`, `ADMIN_LOCAL`.
- Export CSV : `MEDECIN`, `SECRETAIRE`, `ADMIN_LOCAL`.

### `pharmacie.controller.ts`
- `StaffGuard`, `TenantIsolationGuard`, `RolesInternes`.
- Médicaments (`/medicaments` CRUD) : `PHARMACIEN`, `ADMIN_LOCAL`, `SECRETAIRE` pour création ; `MEDECIN`, `INFIRMIER` récupèrent la liste/détails.
- Stocks, alertes, entrées, dispensations, inventaires, sorties, statistiques et ruptures : toujours `PHARMACIEN` + `ADMIN_LOCAL` (+ `SECRETAIRE` sur les lectures) ; certains listing (stocks, inventaires) autorisent `MEDECIN` et `INFIRMIER`.
- Génération de dispensations et dispensation finale (`/dispensations`, `/dispensations/:id/dispenser`) : `PHARMACIEN`, `INFIRMIER`, `ADMIN_LOCAL`.

### `queue.controller.ts`
- `StaffGuard` sur toutes les routes.
- `GET /queue` (rue générale) : tout staff authentifié (pas de limite par rôle).
- `GET /queue/status` et `POST /queue/add` : restreints à `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`, `SECRETAIRE`.

### `staff.controller.ts`
- Mélange de self-service et d’accès admin :
  - `POST /staff/register`: `ADMIN_LOCAL`.
  - `POST /staff/login`: public par défaut.
  - `GET /staff`: `ADMIN_LOCAL`, `MEDECIN` (liste).
  - `GET /staff/debug/all`: ouvert (debug temporaire).
  - `GET /staff/me`: tout `staff` authentifié (self profile).
  - `GET /staff/:id`: `ADMIN_LOCAL`, `MEDECIN`.
  - `PATCH /staff/:id`: cors self-only via service (pas de `RolesInternes` mais restriction métier).
  - `DELETE /staff/:id`: `ADMIN_LOCAL`.
  - Statistiques `/staff/stats/overview`: `ADMIN_LOCAL`.
  - Changements de rôle/statut (`PATCH /:id/role`, `PATCH /:id/status`): `ADMIN_LOCAL`.
  - Upload/suppression photo (`POST/DELETE /:id/photo`): self-service avec `StaffGuard`.

### `subscription.controller.ts`
- `JwtAuthGuard` sur les routes de gestion d’abonnement (création, changement de plan, annulation, portail, webhook providers via `POST /checkout`, `POST /create`, `POST /change-plan`, etc.).
- Les endpoints `GET /plans` et les webhooks (`/webhook/stripe`, `/webhook/flutterwave`, `/webhook/paypal`) ne nécessitent pas de rôle `Staff` (ils exposent des informations publiques ou attendent des fournisseurs).

### `waiting-queue.controller.ts`
- `StaffGuard`, `RolesInternes`.
- Lectures générales (`GET`, `GET /active`, `GET /stats`, `GET /department/:id`, `GET /patient/:id`) : `MEDECIN`, `INFIRMIER`, `ADMIN_LOCAL`, `SECRETAIRE`.
- Ajout (`POST /waiting-queue`), suppression (`DELETE /:id`), mise à jour (`PATCH /:id/status`) : mêmes rôles (avec `INFIRMIER` en tête pour l’ajout opérationnel).
- Les vérifications de présence (`getPatientStatus`) utilisent `ParseIntPipe` et renvoient des messages structurés.

---

Ce document pourra servir de base pour un audit des contrôles d’accès : chaque section décrit le périmètre d’un contrôleur et les rôles autorisés. Si un nouveau rôle ou une nouvelle info sont introduits, il suffit d’ajouter la ligne correspondante dans cette synthèse pour rester cohérent.
