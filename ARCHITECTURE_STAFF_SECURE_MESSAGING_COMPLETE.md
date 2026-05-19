# ARCHITECTURE STAFF SECURE MESSAGING COMPLETE

> **Document de référence maître** pour concevoir, implémenter, tester et déployer un module de messagerie sécurisée intra-hôpital entre membres du staff.
>
> **But**: servir de blueprint de travail complet, pas d’idéation légère, pas d’approximation “MVP vite fait”.
>
> **Statut**: référence d’implémentation.
> **Date**: 19 mai 2026.
> **Périmètre**: `Mediqora-backend`, `Mediqora-frontend`, `MediQora-mobile`.

---

## 1. Intention du module

Construire un module de messagerie sécurisé permettant à des membres du staff appartenant à **une même structure hospitalière** de collaborer en temps réel, de façon traçable, conforme et robuste, sans casser l’architecture SIH existante.

Ce module doit être pensé comme un **produit métier durable** avec:

- sécurité forte
- gouvernance claire
- intégration backend/web/mobile cohérente
- auditabilité
- chiffrement au repos des données sensibles
- support du temps réel
- gestion des droits par `membership`
- stratégie offline réaliste côté mobile
- capacité d’évoluer vers notifications push, pièces jointes, salons de cas cliniques et recherche

---

## 2. Décisions non négociables

### 2.1 Acteur canonique

Le sujet fonctionnel principal du module est **`StaffMembership`**, pas `User`, pas `Identity` seule.

- **acteur métier**: `membershipId`
- **frontière de sécurité**: `structureId`
- **identité humaine affichée**: données de `Identity`

### 2.2 Isolation tenant

Aucune conversation, aucun message, aucune pièce jointe, aucun événement temps réel ne doit traverser les frontières de `structureId`.

### 2.3 Module dédié

La messagerie interne ne doit **pas** être implémentée en étendant `message-interstructure`.

Raison:

- ce module est orienté transferts/avis/inter-structure
- il dépend encore de logiques legacy `User` / `LegacyCompatibilityService`
- il porte des workflows médicaux spécifiques
- son modèle n’est pas celui d’un chat collaboratif interne

### 2.4 Source de vérité

- **HTTP REST** = source de vérité et persistance métier
- **Socket.IO** = accélérateur temps réel, jamais unique source métier

### 2.5 Politique PHI / données cliniques

La messagerie ne doit pas devenir un “dossier médical bis” non gouverné.

Principe:

- texte libre autorisé
- duplication massive de contenu clinique à éviter
- préférer des **références structurées** vers `patient`, `consultation`, `examen`, `hospitalization`, etc.
- les “salons de cas” doivent être gouvernés explicitement

### 2.6 Sécurité websocket renforcée

Le gateway de messagerie doit aller **au-delà** du gateway de notifications actuel:

- rechargement du `StaffMembership` réel depuis la DB
- vérification du statut `ACTIVE`
- validation du `structureId`
- validation de l’accès à la conversation
- validation du token binding (`deviceFingerprint`, `sessionId`)

---

## 3. Réalité actuelle du codebase vérifiée

### 3.1 Backend déjà disponible

Le backend dispose déjà de briques utiles:

- `src/staff/entities/staff-membership.entity.ts`
- `src/staff/entities/membership-role.entity.ts`
- `src/security/guards/secure-auth.guard.ts`
- `src/staff/guards/membership.guard.ts`
- `src/staff/guards/department-scope.guard.ts`
- `src/notification/notification.gateway.ts`
- `src/notification/notification.service.ts`
- `src/audit/*`
- `src/security/encryption/encryption.service.ts`

### 3.2 Web déjà disponible

Le frontend web a déjà:

- `socket.io-client`
- `RTK Query`
- `NotificationProvider`
- une feature métier proche (`transfers`) exploitable comme patron d’intégration

### 3.3 Mobile déjà disponible

Le mobile a déjà:

- stockage sécurisé des tokens et du `membership`
- token binding (`deviceFingerprint`, `sessionId`)
- `Riverpod`
- file d’attente offline générique via `Hive`
- client API robuste avec refresh token

### 3.4 Lacunes actuelles identifiées

- pas de module de chat dédié backend
- pas de client Socket.IO côté mobile
- pas de persistance locale dédiée pour les threads/messages
- pas de push mobile pour messages hors-ligne
- pas de matrice de permissions dédiée au messaging sur web/mobile

---

## 4. Objectifs produit

## 4.1 Objectifs fonctionnels

Le module final doit supporter:

1. conversations directes `1:1`
2. conversations de groupe
3. canaux de département
4. salons de cas cliniques (gouvernés)
5. messages texte
6. réponses à un message (`reply`)
7. mentions ciblées
8. pièces jointes contrôlées
9. état de lecture
10. unread counts
11. notifications temps réel
12. archivage / mute / leave
13. recherche conversationnelle minimale
14. audit sécurité/compliance

## 4.2 Objectifs non fonctionnels

Le module doit être:

- sécurisé par conception
- compatible multi-client (web + mobile)
- résilient aux pertes réseau
- observable
- testable unitairement et en intégration
- extensible sans dette legacy

---

## 5. Ce qu’on ne fera pas comme première implémentation

Même dans une vision standard, certaines fonctionnalités peuvent être **postposées**, sans remettre en cause la qualité du module:

- appels audio/vidéo
- messages vocaux
- réactions emoji avancées
- édition collaborative temps réel
- traduction automatique
- E2EE complet multi-device avec gestion de clés utilisateur complexe

Ces éléments peuvent venir ensuite. Ils ne sont pas nécessaires pour un module standard hospitalier de bonne qualité.

---

## 6. Modèle métier cible

## 6.1 Entités principales

### `StaffConversation`

Représente un thread/canal.

**Champs clés**:

- `id: uuid`
- `structureId: uuid`
- `type: DIRECT | GROUP | DEPARTMENT | CASE_ROOM`
- `title?: string`
- `departmentId?: number`
- `patientId?: number`
- `createdByMembershipId: uuid`
- `lastMessageAt?: timestamp`
- `lastMessagePreview?: string`
- `isArchived: boolean`
- `archivedAt?: timestamp`
- `metadata?: jsonb`
- `createdAt`
- `updatedAt`

**Index recommandés**:

- `(structureId, type)`
- `(structureId, departmentId)`
- `(patientId)` pour les `CASE_ROOM`
- `(lastMessageAt DESC)`

### `StaffConversationParticipant`

Représente la participation d’un membership à une conversation.

**Champs clés**:

- `id: uuid`
- `conversationId: uuid`
- `membershipId: uuid`
- `participantRole: OWNER | MODERATOR | MEMBER`
- `joinedAt`
- `leftAt?: timestamp`
- `mutedUntil?: timestamp`
- `isArchivedLocally: boolean`
- `lastReadSequence?: bigint`
- `lastReadAt?: timestamp`
- `notificationLevel: ALL | MENTIONS_ONLY | NONE`

**Contraintes**:

- unicité `(conversationId, membershipId)`
- ne jamais supprimer l’historique métier sans raison légale claire

**Index recommandés**:

- `(membershipId, leftAt)`
- `(conversationId, leftAt)`
- `(membershipId, lastReadSequence)`

### `StaffMessage`

Représente un message.

**Champs clés**:

- `id: uuid`
- `conversationId: uuid`
- `senderMembershipId: uuid`
- `sequenceNumber: bigint`
- `type: TEXT | SYSTEM | REFERENCE | FILE | CLINICAL_REFERENCE`
- `bodyEncrypted?: text`
- `bodyPreview?: varchar`
- `replyToMessageId?: uuid`
- `mentions?: jsonb`
- `metadata?: jsonb`
- `editedAt?: timestamp`
- `deletedAt?: timestamp`
- `createdAt`
- `updatedAt`
- `senderDisplayNameSnapshot: varchar`
- `senderRoleSnapshot: varchar`

**Pourquoi `sequenceNumber` est obligatoire**:

- ordre stable par conversation
- pagination cursor fiable
- calcul unread plus simple
- évite les collisions de tri sur `createdAt`

**Index recommandés**:

- `(conversationId, sequenceNumber DESC)`
- `(senderMembershipId, createdAt DESC)`
- `(replyToMessageId)`

### `StaffMessageAttachment`

Représente une pièce jointe stockée hors DB.

**Champs clés**:

- `id: uuid`
- `messageId: uuid`
- `storageKey: varchar`
- `fileName: varchar`
- `mimeType: varchar`
- `sizeBytes: bigint`
- `sha256: varchar`
- `encrypted: boolean`
- `scanStatus: PENDING | CLEAN | REJECTED`
- `uploadedByMembershipId: uuid`
- `createdAt`

**Index recommandés**:

- `(messageId)`
- `(scanStatus)`
- `(uploadedByMembershipId, createdAt DESC)`

### `StaffConversationEvent` (optionnel mais recommandé)

Journal métier des événements conversationnels.

Exemples:

- participant ajouté
- participant retiré
- canal renommé
- canal archivé
- salon de cas clôturé

Cela évite de polluer `StaffMessage` avec trop de faux messages système.

---

## 6.2 Invariants métier

1. une conversation appartient à **une seule** structure
2. tous les participants actifs d’une conversation appartiennent à cette même structure
3. un membership suspendu/terminé ne peut plus envoyer ni recevoir de nouveaux messages
4. un `DIRECT` ne doit exister qu’une seule fois par paire logique de participants actifs au sein d’une structure
5. un `DEPARTMENT` ne doit être créé que si `departmentId` est défini
6. un `CASE_ROOM` doit avoir un propriétaire métier explicite et une politique de fermeture
7. l’ordre d’affichage des messages repose sur `sequenceNumber`, pas sur `createdAt`

---

## 7. Typologie des conversations

## 7.1 `DIRECT`

Conversation 1:1 entre deux memberships.

Utilisation:

- coordination rapide
- relance interne
- clarification opérationnelle

Règle:

- unique par paire de memberships actifs dans la structure

## 7.2 `GROUP`

Conversation libre mais gouvernée.

Utilisation:

- staff d’un service
- coordination équipe de garde
- groupe de supervision

Règle:

- création réservée à certains rôles
- ajout/suppression de participants audités

## 7.3 `DEPARTMENT`

Canal métier de département.

Utilisation:

- urgences
- cardiologie
- pharmacie
- bloc opératoire

Règle:

- `departmentId` obligatoire
- politique de lecture/écriture selon rôle et scope

## 7.4 `CASE_ROOM`

Salon lié à un cas/patient.

Utilisation:

- coordination autour d’un cas sensible
- discussion pluridisciplinaire
- suivi court terme

Règle:

- accès strictement limité
- cycle de vie maîtrisé
- contenu fortement audité
- idéalement fermeture/archivage après résolution

---

## 8. Permissions et gouvernance

## 8.1 Nouvelle ressource métier

Créer une ressource dédiée:

- backend: `STAFF_MESSAGING`
- frontend web: `ResourceType.STAFF_MESSAGING`
- mobile: `ResourceType.staffMessaging`

## 8.2 Actions minimales

- `READ_CONVERSATION`
- `CREATE_DIRECT_CONVERSATION`
- `CREATE_GROUP_CONVERSATION`
- `CREATE_DEPARTMENT_CHANNEL`
- `CREATE_CASE_ROOM`
- `SEND_MESSAGE`
- `ADD_PARTICIPANT`
- `REMOVE_PARTICIPANT`
- `ARCHIVE_CONVERSATION`
- `DELETE_OWN_MESSAGE`
- `MODERATE_MESSAGE`
- `DOWNLOAD_ATTACHMENT`

## 8.3 Règles cibles

### Lecture / envoi direct

Peut être ouvert à tous les memberships actifs de la structure, sauf politique spécifique contraire.

### Création groupe

Rôles recommandés:

- `ADMIN_HOPITAL`
- `MEDECIN_DIRECTEUR`
- `MEDECIN_CHEF_SERVICE`
- `INFIRMIER_CHEF`

### Canal département

Création recommandée:

- `ADMIN_HOPITAL`
- `MEDECIN_DIRECTEUR`
- `MEDECIN_CHEF_SERVICE`
- `INFIRMIER_CHEF`

### Salon de cas clinique

Création recommandée:

- `MEDECIN_DIRECTEUR`
- `MEDECIN_CHEF_SERVICE`
- `MEDECIN_SUPERVISEUR`
- `MEDECIN_SIMPLE`
- éventuellement `INFIRMIER_CHEF` / `INFIRMIER_SUPERVISEUR` selon politique

### Modération

- `OWNER`
- `MODERATOR`
- rôles structurels élevés selon politique

---

## 9. Politique de contenu clinique

## 9.1 Règle directrice

La messagerie n’est pas le dossier médical.

## 9.2 Autorisé

- coordination opérationnelle
- messages textuels courts
- références structurées vers objets métiers
- mention d’une action à faire
- partage de document contrôlé

## 9.3 À éviter / interdire selon canal

- copier-coller massif de notes cliniques
- stockage sauvage de résultats complets dans le corps du message
- diffusion large de données patient dans des groupes non ciblés

## 9.4 Recommandation produit

Introduire `CLINICAL_REFERENCE` et `REFERENCE` comme types de message permettant:

- un texte court
- un lien profond sécurisé
- une métadonnée structurée

Exemple:

- référence vers `consultationId`
- référence vers `hospitalizationId`
- référence vers `examenId`

---

## 10. Architecture backend cible

## 10.1 Nouveau module

Créer:

`src/staff-messaging/`

### Arborescence recommandée

```text
src/staff-messaging/
  staff-messaging.module.ts
  staff-messaging.controller.ts
  staff-messaging.gateway.ts
  staff-messaging.service.ts
  staff-conversation.entity.ts
  staff-conversation-participant.entity.ts
  staff-message.entity.ts
  staff-message-attachment.entity.ts
  staff-conversation-event.entity.ts
  dto/
    create-conversation.dto.ts
    add-participant.dto.ts
    send-message.dto.ts
    mark-read.dto.ts
    list-conversations.dto.ts
    list-messages.dto.ts
  guards/
    conversation-access.guard.ts
    messaging-permission.guard.ts
  decorators/
    require-messaging-permission.decorator.ts
    get-conversation-context.decorator.ts
  services/
    conversation-query.service.ts
    unread-counter.service.ts
    attachment-policy.service.ts
    attachment-storage.service.ts
    message-encryption.service.ts
    conversation-membership.service.ts
  tests/
    ...
```

## 10.2 Réutilisation des briques existantes

À réutiliser:

- `SecureAuthGuard`
- `MembershipGuard`
- `DepartmentScopeGuard` quand pertinent
- `NotificationService`
- `AuditService`
- `EncryptionService`
- cache manager / Redis

À ne pas réutiliser comme socle métier:

- `message-interstructure`
- `LegacyCompatibilityService`

## 10.3 Contrôleurs REST

Le contrôleur doit exposer des endpoints simples, stables et paginables.

### Endpoints cœur

- `GET /staff-messages/conversations`
- `POST /staff-messages/conversations`
- `GET /staff-messages/conversations/:conversationId`
- `GET /staff-messages/conversations/:conversationId/messages`
- `POST /staff-messages/conversations/:conversationId/messages`
- `POST /staff-messages/conversations/:conversationId/read`
- `POST /staff-messages/conversations/:conversationId/participants`
- `DELETE /staff-messages/conversations/:conversationId/participants/:membershipId`
- `POST /staff-messages/conversations/:conversationId/archive`
- `POST /staff-messages/messages/:messageId/delete`

### Endpoints attachments

- `POST /staff-messages/attachments/presign`
- `POST /staff-messages/attachments/confirm`
- `GET /staff-messages/attachments/:attachmentId/download`

### Endpoints utilitaires

- `GET /staff-messages/unread-count`
- `GET /staff-messages/search`

---

## 11. Architecture websocket cible

## 11.1 Namespace

Créer un namespace dédié:

- namespace: `/messages`
- path: `/api/socket.io`

## 11.2 Auth handshake

Le client doit envoyer dans `auth`:

- `token`
- `deviceFingerprint`
- `sessionId`

Le serveur doit:

1. vérifier le JWT
2. recharger `membership`
3. vérifier `ACTIVE`
4. vérifier `structureId`
5. vérifier token binding
6. rejoindre automatiquement la room `membership-{membershipId}`

## 11.3 Rooms

- `membership-{membershipId}` → alertes ciblées
- `conversation-{conversationId}` → diffusion du thread
- `structure-{structureId}` → événements internes contrôlés si besoin

## 11.4 Événements sortants

- `conversation.created`
- `conversation.updated`
- `conversation.archived`
- `message.created`
- `message.updated`
- `message.deleted`
- `receipt.read`
- `typing.started`
- `typing.stopped`
- `unread.count.updated`

## 11.5 Événements entrants

- `conversation.join`
- `conversation.leave`
- `typing.start`
- `typing.stop`
- `receipt.read`

### Important

Les événements `send message` doivent rester côté REST pour la persistance principale. Le websocket ne doit pas devenir la seule voie de création métier.

---

## 12. Notifications

## 12.1 Réutiliser `NotificationService`

Le module doit s’appuyer sur `NotificationService` pour:

- alerte de nouveau message
- invitation dans une conversation
- mention ciblée
- pièce jointe disponible / rejetée

## 12.2 Nouveaux types à ajouter

Dans `src/notification/notification.entity.ts`, prévoir:

- `STAFF_MESSAGE`
- `CONVERSATION_INVITE`
- `MESSAGE_MENTION`
- `MESSAGE_ATTACHMENT_READY`

## 12.3 Règle d’envoi

- les notifications structurées vont à `membershipId`
- éventuellement doublées à `userId` seulement si une compatibilité legacy l’impose, mais ce ne doit pas être le chemin principal du module

---

## 13. Chiffrement et protection des données

## 13.1 Chiffrement au repos

Chiffrer au minimum:

- corps du message
- métadonnées sensibles du message
- éventuellement les métadonnées sensibles d’attachement

## 13.2 AAD stable obligatoire

Utiliser uniquement des champs stables dans `additionalAuthenticatedData`:

- `messageId`
- `conversationId`
- `structureId`
- `senderMembershipId`

Ne pas inclure:

- statut mutable
- champs de workflow instables
- `departmentId` si modifiable
- champs de présentation

## 13.3 Pièces jointes

Stockage recommandé:

- objet storage externe
- clé de stockage opaque
- hash `sha256`
- antivirus / scan asynchrone
- téléchargement sous contrôle métier

## 13.4 Politique de suppression

- suppression utilisateur = soft delete logique
- conservation auditée si contrainte légale / forensic
- révocation d’un membership ne supprime pas l’historique, mais coupe l’accès

---

## 14. Audit et conformité

## 14.1 Nouvelles ressources d’audit

Ajouter si nécessaire dans l’audit:

- `STAFF_CONVERSATION`
- `STAFF_MESSAGE`
- `STAFF_MESSAGE_ATTACHMENT`

## 14.2 Actions à auditer

- création de conversation
- ajout/retrait participant
- création de message
- suppression logique de message
- téléchargement de pièce jointe
- accès refusé
- ouverture de `CASE_ROOM`
- fermeture de `CASE_ROOM`

## 14.3 Ce qu’on n’audite pas de façon lourde

- `typing.start`
- `typing.stop`
- événements d’UI non significatifs

---

## 15. Stratégie de performance et cache

## 15.1 Cache backend

Mettre en cache:

- liste de conversations d’un membership
- unread count global
- unread count par conversation si utile

Ne pas mettre en cache agressif:

- messages en cours d’écriture
- accès de sécurité / membership actif

## 15.2 Pagination

Toujours paginer les messages par cursor basé sur `sequenceNumber`.

Éviter les offsets lourds.

## 15.3 Index critiques

- conversation par `membership`
- messages par `conversationId + sequenceNumber`
- unread par `lastReadSequence`
- attachments par `messageId`

---

## 16. Architecture frontend web cible

## 16.1 Nouveau dossier feature

Créer:

`Mediqora-frontend/src/features/messaging/`

### Arborescence recommandée

```text
src/features/messaging/
  index.ts
  MessagingPage.tsx
  messagingApi.ts
  types.ts
  hooks/
    useMessagingSocket.ts
    useConversationList.ts
    useUnreadCount.ts
  components/
    ConversationList.tsx
    ConversationItem.tsx
    ThreadView.tsx
    MessageBubble.tsx
    MessageComposer.tsx
    ParticipantPicker.tsx
    TypingIndicator.tsx
    AttachmentPicker.tsx
```

## 16.2 Intégration RTK Query

Ajouter des tags dédiés dans `src/api/apiSlice.ts`:

- `MessagingConversations`
- `MessagingMessages`
- `MessagingUnread`

## 16.3 Intégration temps réel

Créer un hook `useMessagingSocket.ts` inspiré de `NotificationProvider.tsx`.

Règles:

- utiliser le token du store
- envoyer `deviceFingerprint` / `sessionId`
- invalider finement les tags RTK Query
- rejoindre/quitter les rooms selon thread actif

## 16.4 UX cible web

Le module web doit proposer:

- colonne gauche: conversations
- panneau central: thread
- composer en bas
- unread badges
- état de connexion
- fallback offline / reconnexion

---

## 17. Architecture mobile cible

## 17.1 Dépendance temps réel

Côté Flutter, utiliser **`socket_io_client`**.

Raison:

- compatibilité directe avec le backend Socket.IO
- gestion des namespaces
- reconnexion plus simple

## 17.2 Nouveau dossier feature

Créer:

`MediQora-mobile/lib/features/messaging/`

### Arborescence recommandée

```text
lib/features/messaging/
  domain/
    messaging_models.dart
  data/
    messaging_repository.dart
    messaging_socket_client.dart
    messaging_local_store.dart
  application/
    messaging_providers.dart
    messaging_notifier.dart
  presentation/
    pages/
      messaging_page.dart
      conversation_page.dart
    widgets/
      conversation_tile.dart
      message_bubble.dart
      message_input.dart
      typing_indicator.dart
```

## 17.3 Stockage local mobile

Créer une persistance locale dédiée pour:

- conversations récemment ouvertes
- derniers messages du thread
- brouillons locaux
- file d’attente de messages sortants

La file offline générique existante peut être réutilisée partiellement, mais il faut une couche métier dédiée pour:

- `pending`
- `sent`
- `failed`
- `retrying`

## 17.4 Règles offline mobile

### Message envoyé hors ligne

- création locale du message optimiste
- état `pending`
- envoi REST différé
- remplacement par message confirmé au retour réseau

### Réception hors ligne

- pas de temps réel
- synchronisation au retour réseau
- mise à jour des unread et des threads

## 17.5 Push mobile (phase standard avancée)

Prévoir ensuite:

- `firebase_messaging`
- éventuellement `flutter_local_notifications`

Mais la première base robuste peut être livrée sans push, à condition que le polling/sync soit propre.

---

## 18. Politique pièces jointes

## 18.1 Types autorisés

Limiter par défaut:

- PDF
- images médicales non exécutables
- documents bureautiques validés si nécessaire

Interdire:

- exécutables
- scripts
- archives non contrôlées

## 18.2 Pipeline recommandé

1. création d’une demande d’upload
2. contrôle MIME / taille
3. presign ou upload sécurisé
4. scan antivirus / validation
5. confirmation côté backend
6. rattachement au message
7. notification si disponible

## 18.3 Limites par défaut

À ajuster, mais prévoir:

- taille max par fichier
- nombre max de fichiers par message
- quotas par conversation / par membership / par structure

---

## 19. Recherche

La recherche standard doit couvrir:

- titre de conversation
- nom participant
- texte du message (si indexation autorisée)
- références métier liées

Attention:

- si `body` est chiffré au repos, la stratégie d’indexation doit être pensée explicitement
- au départ, une recherche limitée aux previews / métadonnées peut suffire

---

## 20. Observabilité

## 20.1 Logs

Tracer:

- création conversation
- envoi message
- erreurs websocket auth
- refus d’accès
- upload attachment
- recalcul unread

Ne jamais logger:

- contenu clair des messages
- tokens
- secrets
- données patient sensibles en clair

## 20.2 Metrics

Créer des métriques:

- conversations créées
- messages envoyés
- unread recalculés
- erreurs gateway
- échecs de scan attachment
- latence moyenne fetch messages

## 20.3 Alerting

Mettre sous surveillance:

- explosion des erreurs websocket auth
- volume de pièces jointes rejetées
- temps de réponse conversation/messages
- augmentation anormale des refus d’accès

---

## 21. Tests requis

## 21.1 Backend unit tests

- création de conversation directe
- blocage cross-structure
- blocage membership inactif
- calcul unread
- `sequenceNumber` ordonné
- chiffrement/déchiffrement message
- policies attachments

## 21.2 Backend integration tests

- REST + guards
- websocket auth + join room
- notifications après envoi message
- lecture / mark-as-read
- révocation membership coupe l’accès
- `CASE_ROOM` restreint aux bons rôles

## 21.3 Frontend web tests

- rendering conversation list
- invalidation RTK Query sur événements socket
- unread badges
- composer + optimistic update
- fallback erreur API

## 21.4 Mobile tests

- providers Riverpod
- persistance locale `Hive`
- socket reconnect
- file offline message
- remplacement `pending` → `sent`
- état session/membership requis

## 21.5 Tests de charge et robustesse

- lecture thread long
- burst de messages dans même conversation
- reconnexion websocket
- recalcul unread massif

## 21.6 Tests sécurité

- accès conversation hors structure
- usurpation `membershipId`
- token binding invalide
- download attachment non autorisé
- participant retiré qui tente encore de lire/envoyer

---

## 22. Plan d’implémentation A à Z

## Vague 0 — Cadre et schéma

- finaliser ce document
- valider conventions de nommage
- valider matrice de permissions
- préparer migrations DB
- ajouter types d’audit / notification

## Vague 1 — Backend cœur métier

- créer module `staff-messaging`
- créer entités
- migrations DB
- services de conversation et message
- endpoints REST cœur
- unread counts
- audit de base

## Vague 2 — Backend temps réel et sécurité renforcée

- gateway dédié `/messages`
- auth websocket renforcée
- rooms et événements
- invalidation cache
- mentions et notifications conversationnelles

## Vague 3 — Web complet

- nouvelle feature `messaging`
- API RTK Query
- socket hook
- UI liste + thread + composer
- unread global
- intégration sidebar / route

## Vague 4 — Mobile complet

- repo + providers + UI
- client Socket.IO Flutter
- cache local conversation/message
- queue offline dédiée
- synchronisation robuste

## Vague 5 — Attachments / search / hardening

- pipeline upload sécurisé
- scan antivirus
- recherche minimale
- compression / quotas / tuning

## Vague 6 — Push / polish / production readiness

- push mobile
- observabilité avancée
- tests de charge
- documentation opérationnelle

---

## 23. Fichiers existants à modifier ou étendre

## 23.1 Backend

### Nouveaux fichiers

Créer dans `Mediqora-backend`:

- `src/staff-messaging/**`
- migration TypeORM dédiée

### Fichiers existants à modifier

- `src/notification/notification.entity.ts`
- `src/notification/notification.service.ts`
- `src/audit/audit.entity.ts`
- `src/app.module.ts` ou module principal d’assemblage
- éventuellement `src/security/security.module.ts` si besoin d’export spécifique

### Fichiers à **ne pas** détourner comme base métier

- `src/message-interstructure/message-interstructure.entity.ts`
- `src/message-interstructure/message-interstructure.service.ts`
- `src/staff/services/legacy-compatibility.service.ts`

## 23.2 Frontend web

### Nouveaux fichiers

Créer dans `Mediqora-frontend`:

- `src/features/messaging/**`

### Fichiers existants à modifier

- `src/api/apiSlice.ts`
- `src/components/layout/Sidebar.tsx`
- `src/App.tsx`
- `src/features/notifications/NotificationProvider.tsx`
- `src/hooks/usePermissions.ts`
- `src/utils/permissionsService.ts`

## 23.3 Mobile

### Nouveaux fichiers

Créer dans `MediQora-mobile`:

- `lib/features/messaging/**`

### Fichiers existants à modifier

- `pubspec.yaml`
- `lib/services/permissions_service.dart`
- `lib/main.dart` si initialisation nécessaire
- `lib/widgets/app_topbar.dart` si badge unread
- éventuellement `lib/core/offline/*`

---

## 24. Anti-patterns interdits

1. baser la messagerie interne sur `User.id` legacy
2. créer une conversation cross-structure “temporairement”
3. envoyer les messages critiques uniquement via websocket
4. compter sur `createdAt` seul pour l’ordre des messages
5. stocker les bodies sensibles en clair dans la DB
6. contourner `MembershipGuard`
7. laisser un participant retiré continuer à lire le thread via cache local non invalidé
8. transformer la messagerie en stockage libre de PHI sans gouvernance
9. dupliquer `NotificationGateway` au lieu de créer un vrai gateway de messaging sécurisé
10. embarquer des champs AAD instables dans le chiffrement

---

## 25. Définition de Done du module standard

Le module sera considéré “au standard” lorsque:

- backend dédié en place
- schéma DB migré et testé
- conversations `DIRECT`, `GROUP`, `DEPARTMENT` opérationnelles
- `CASE_ROOM` cadré ou explicitement gelé pour une vague suivante
- unread counts corrects
- auth websocket renforcée
- notifications de message opérationnelles
- chiffrement au repos du contenu sensible actif
- audit sécurité présent
- web complet utilisable en production
- mobile complet utilisable avec stratégie offline réaliste
- tests unitaires et d’intégration principaux verts
- documentation d’exploitation rédigée

---

## 26. Checklist d’exécution senior

## Backend

- [ ] créer entités et migrations
- [ ] définir permissions et decorators
- [ ] implémenter services métier
- [ ] implémenter REST paginé
- [ ] implémenter unread counter performant
- [ ] intégrer audit
- [ ] intégrer notifications
- [ ] implémenter gateway `/messages`
- [ ] durcir auth websocket
- [ ] sécuriser attachments
- [ ] écrire tests unitaires + intégration

## Web

- [ ] créer `messagingApi.ts`
- [ ] ajouter tags RTK Query
- [ ] créer `useMessagingSocket.ts`
- [ ] créer page principale
- [ ] gérer unread badges
- [ ] intégrer sidebar et routing
- [ ] écrire tests UI critiques

## Mobile

- [ ] ajouter `socket_io_client`
- [ ] créer repository + providers
- [ ] créer store local messages/conversations
- [ ] implémenter queue offline dédiée
- [ ] intégrer UI conversationnelle
- [ ] gérer reconnexion + sync
- [ ] écrire tests métier essentiels

## Sécurité / conformité

- [ ] chiffrer le contenu sensible
- [ ] définir AAD stable
- [ ] auditer actions critiques
- [ ] empêcher cross-tenant
- [ ] couper accès à membership révoqué
- [ ] sécuriser download attachment

---

## 27. Conclusion opérationnelle

La bonne architecture pour Mediqora est un **module de messagerie staff dédié**, fondé sur:

- `membershipId` comme acteur principal
- `structureId` comme frontière stricte
- REST comme source de vérité
- Socket.IO comme accélérateur temps réel
- notifications séparées mais intégrées
- chiffrement, audit et permissions comme exigences natives

Ce document doit servir de **source de vérité de conception** avant toute implémentation.

Si une décision future contredit ce document, elle doit être justifiée explicitement par:

- une contrainte sécurité
- une contrainte métier
- une contrainte performance
- ou une contrainte de conformité

Pas par confort, pas par raccourci, pas par dette legacy.
