# 🔧 Documentation Technique - Implémentation Système Hybride

## 📋 Vue d'Ensemble de l'Implémentation

Cette implémentation permet deux modes de communication interstructure :
- **AVIS** : Partage de résumé médical sans copie de données
- **TRANSFERT** : Copie complète du dossier médical vers une autre structure

---

## 🗂️ Fichiers Modifiés/Créés

### 1. Entités

#### `message-interstructure.entity.ts`
**Nouveaux champs ajoutés :**

```typescript
// Pour AVIS - Données médicales partagées
sharedMedicalData?: {
  patientInfo?: { age, bloodType, allergies, antecedents... };
  consultations?: Array<...>;
  examens?: Array<...>;
  ordonnances?: Array<...>;
  hospitalisations?: Array<...>;
};

// Pour AVIS - Réponse du médecin consulté
avisResponse?: {
  respondedBy?: number;
  respondedAt?: string;
  diagnostic?: string;
  recommandations?: string;
  traitementPropose?: string;
  needsTransfer?: boolean;
  urgency?: 'low' | 'medium' | 'high';
};

// Pour TRANSFERT - Traçabilité
transferredPatientId?: number;
originalPatientId?: number;
transferMetadata?: {
  copiedConsultations?: number;
  copiedExamens?: number;
  copiedOrdonnances?: number;
  copiedHospitalizations?: number;
  transferReason?: string;
};
```

#### `patient.entity.ts`
**Nouveaux champs ajoutés :**

```typescript
// Statut de transfert
isTransferred: boolean;  // Patient transféré vers une autre structure

// Traçabilité du transfert
transferredToStructure?: number;      // ID de la structure receveuse
transferredFromStructure?: number;    // ID de la structure d'origine
originalPatientId?: number;           // ID du patient dans la structure d'origine
transferMessageId?: number;           // ID du message de transfert
```

---

### 2. DTOs Créés

#### `medical-summary.dto.ts`
Définit la structure du résumé médical partagé pour les AVIS.

```typescript
export class MedicalSummaryDto {
  patientInfo?: PatientInfoSummary;
  consultations?: ConsultationSummary[];
  examens?: ExamenSummary[];
  ordonnances?: OrdonnanceSummary[];
  hospitalisations?: HospitalizationSummary[];
}
```

#### `avis-response.dto.ts`
Définit la structure de la réponse à un AVIS.

```typescript
export class AvisResponseDto {
  diagnostic?: string;
  recommandations?: string;
  traitementPropose?: string;
  needsTransfer?: boolean;
  urgency?: AvisUrgency;  // low | medium | high
}
```

#### `structure-response.dto.ts`
Définit les informations d'une structure pour la liste des structures disponibles.

---

### 3. Service

#### `message-interstructure.service.ts`

**Nouvelles méthodes implémentées :**

##### A. `generateMedicalSummary(patientId: number)`
**Fonction :** Génère un résumé médical complet du patient

**Logique :**
1. Récupère le patient et calcule son âge
2. Récupère les 10 dernières consultations
3. Récupère les 10 derniers examens
4. Récupère les 5 dernières ordonnances
5. Récupère les 5 dernières hospitalisations
6. Formate tout en un objet JSON structuré

**Utilisation :** Appelé automatiquement lors de la création d'un message de type AVIS

##### B. `respondToAvis(messageId, staffId, response)`
**Fonction :** Permet à un médecin de répondre à une demande d'avis

**Logique :**
1. Vérifie que le message est de type AVIS et en statut PENDING
2. Stocke la réponse dans `avisResponse`
3. Change le statut à COMPLETED
4. Envoie une notification à l'émetteur

##### C. `completePatientTransfer(messageId, staffId)`
**Fonction :** Effectue le transfert complet du patient

**Logique :**
1. Vérifie que le message est de type TRANSFERT et ACCEPTED
2. Crée une copie du patient dans la structure receveuse
3. Copie les consultations (20 dernières)
4. Copie les examens (20 derniers)
5. Copie les ordonnances (10 dernières)
6. Copie les hospitalisations (5 dernières)
7. Marque le patient d'origine comme `isTransferred = true`
8. Enregistre les métadonnées du transfert
9. Change le statut du message à COMPLETED

**Note :** Les relations avec staff/department ne sont pas copiées car ils appartiennent à la structure d'origine.

##### D. Modification de `create()`
**Ajout :** Génération automatique du résumé médical pour les AVIS

```typescript
if (dto.type === MessageType.AVIS) {
  const medicalSummary = await this.generateMedicalSummary(dto.patientId);
  message.sharedMedicalData = medicalSummary as any;
}
```

##### E. Modification de `updateStatus()`
**Ajout :** Déclenchement automatique du transfert lors de l'acceptation

```typescript
if (dto.status === MessageStatus.ACCEPTED && message.type === MessageType.TRANSFERT) {
  // Déclencher le transfert complet automatiquement
  const transferResult = await this.completePatientTransfer(messageId, staffUserId);
  return transferResult.message;
}
```

---

### 4. Contrôleur

#### `message-interstructure.controller.ts`

**Nouveaux endpoints ajoutés :**

##### `GET /transfers/patient/:patientId/medical-summary`
Génère et retourne le résumé médical d'un patient

##### `POST /transfers/:id/respond-avis`
Permet de répondre à une demande d'avis

**Body :** `AvisResponseDto`

---

### 5. Module

#### `message-interstructure.module.ts`

**Nouvelles dépendances ajoutées :**
```typescript
TypeOrmModule.forFeature([
  // ... existants
  Consultation,
  Examen,
  Ordonnance,
  Hospitalization,
])
```

---

## 🔄 Flux de Données

### Flux AVIS

```
┌─────────────┐                    ┌─────────────┐
│ Structure A │                    │ Structure B │
└──────┬──────┘                    └──────┬──────┘
       │                                  │
       │ 1. POST /transfers               │
       │    type: AVIS                    │
       ├──────────────────────────────────>
       │                                  │
       │ Génération auto du résumé        │
       │ médical (sharedMedicalData)      │
       │                                  │
       │                    2. GET /incoming
       │                    Consulte résumé
       │                                  │
       │         3. POST /:id/respond-avis│
       │         (diagnostic, recommandations)
       │<──────────────────────────────────
       │                                  │
       │ 4. GET /outgoing                 │
       │ Lit avisResponse                 │
       │                                  │
```

### Flux TRANSFERT

```
┌─────────────┐                    ┌─────────────┐
│ Structure A │                    │ Structure B │
└──────┬──────┘                    └──────┬──────┘
       │                                  │
       │ 1. POST /transfers               │
       │    type: TRANSFERT               │
       ├──────────────────────────────────>
       │                                  │
       │                    2. GET /incoming
       │                    Consulte demande
       │                                  │
       │              3. PATCH /:id/status│
       │              { status: ACCEPTED }│
       │<──────────────────────────────────
       │                                  │
       │            ┌──────────────────┐  │
       │            │ TRANSFERT AUTO   │  │
       │            │ - Copie patient  │  │
       │            │ - Copie dossiers │  │
       │            │ - Traçabilité    │  │
       │            └──────────────────┘  │
       │                                  │
   Patient                          Nouveau Patient
   marqué                           créé avec tous
   "transféré"                      les dossiers
```

---

## 🔒 Sécurité et Permissions

### Authentification
- Tous les endpoints protégés par `StaffGuard`
- Accès basé sur le `userId` du staff

### Isolation des Données
- Chaque structure ne voit que ses propres messages
- Les patients appartiennent à UNE structure (via `user_id`)
- Pas d'accès cross-structure sans message explicite

### Traçabilité
- Tous les transferts sont enregistrés
- Liens bidirectionnels entre patients d'origine et copiés
- Métadonnées complètes sur ce qui a été copié

---

## ⚡ Performance

### Optimisations Implémentées

1. **Limitation des données copiées**
   - Consultations : 20 dernières
   - Examens : 20 derniers
   - Ordonnances : 10 dernières
   - Hospitalisations : 5 dernières

2. **Utilisation de `Promise.all`**
   - Copie parallèle des différentes entités
   - Réduction du temps de transfert

3. **Sélection de champs spécifiques**
   - Endpoint `available-structures` ne charge que les champs nécessaires

---

## 🧪 Tests Recommandés

### Tests Unitaires à Créer

1. **generateMedicalSummary()**
   - Test avec patient sans données
   - Test avec patient complet
   - Test calcul de l'âge

2. **respondToAvis()**
   - Test réponse valide
   - Test réponse à un AVIS déjà répondu
   - Test réponse à un TRANSFERT (devrait échouer)

3. **completePatientTransfer()**
   - Test transfert complet
   - Test transfert déjà effectué
   - Test transfert non accepté
   - Test compteur de copies

### Tests d'Intégration à Créer

1. **Flux AVIS complet**
   - Création → Consultation résumé → Réponse → Lecture réponse

2. **Flux TRANSFERT complet**
   - Création → Acceptation → Vérification copie → Vérification traçabilité

3. **Tests de sécurité**
   - Tentative d'accès à un message d'une autre structure
   - Tentative de répondre à un AVIS d'une autre structure

---

## 📊 Base de Données

### Migrations Nécessaires

**Important :** Les modifications des entités nécessitent une migration de base de données.

```bash
npm run migration:generate -- src/migrations/AddHybridTransferSystem
npm run migration:run
```

**Colonnes ajoutées :**

**Table `message_inter_structure` :**
- `sharedMedicalData` (json, nullable)
- `avisResponse` (json, nullable)
- `transferredPatientId` (int, nullable)
- `originalPatientId` (int, nullable)
- `transferMetadata` (json, nullable)

**Table `patient` :**
- `isTransferred` (boolean, default false)
- `transferredToStructure` (int, nullable)
- `transferredFromStructure` (int, nullable)
- `originalPatientId` (int, nullable)
- `transferMessageId` (int, nullable)

---

## 🚀 Déploiement

### Étapes de Déploiement

1. Backup de la base de données
2. Exécution des migrations
3. Redémarrage de l'application
4. Test des endpoints avec Swagger
5. Vérification des logs

### Configuration Requise

Aucune configuration supplémentaire nécessaire. Le système utilise les configurations existantes.

---

## 📝 Notes de Développement

### Limitations Connues

1. **Fichiers attachés**
   - Les fichiers d'examens sont copiés par référence
   - Peut nécessiter une copie physique des fichiers

2. **Relations non copiées**
   - Staff et Department ne sont pas copiés (appartiennent à la structure d'origine)
   - Les consultations copiées n'ont pas de médecin assigné

3. **Synchronisation**
   - Pas de synchronisation après transfert
   - Modifications dans la structure d'origine ne sont pas répercutées

### Améliorations Futures Possibles

1. **Système de permissions granulaires**
   - Permettre à la structure d'origine de choisir quelles données partager

2. **Historique des modifications**
   - Tracker les modifications post-transfert

3. **Révocation de transfert**
   - Permettre d'annuler un transfert

4. **Synchronisation bidirectionnelle**
   - Maintenir un lien actif entre les deux dossiers

---

## 📞 Support Technique

Pour toute question sur l'implémentation :
1. Consultez ce document
2. Consultez `GUIDE_UTILISATION.md`
3. Vérifiez les tests unitaires (quand créés)
4. Contactez l'équipe de développement


