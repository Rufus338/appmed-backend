# 🏥 Architecture CHU - Gouvernance & Traçabilité

## 📋 Vue d'Ensemble

Ce document définit l'architecture cible pour transformer le système de planning en un module institutionnel CHU conforme aux exigences médico-légales et organisationnelles.

---

## 1️⃣ GOUVERNANCE OFFICIELLE DU PLANNING

### 1.1 États du Planning (ScheduleStatus)

```typescript
export enum ScheduleStatus {
  // États existants (à conserver)
  DRAFT = 'DRAFT', // Brouillon - modifiable librement
  CONFIRMED = 'CONFIRMED', // Confirmé par l'admin (déprécié → remplacer par SUBMITTED)
  ACTIVE = 'ACTIVE', // Actif (déprécié → remplacer par PUBLISHED)
  COMPLETED = 'COMPLETED', // Terminé
  CANCELLED = 'CANCELLED', // Annulé

  // ⭐ Nouveaux états CHU
  SUBMITTED = 'SUBMITTED', // Soumis à validation (non modifiable sauf par validateur)
  VALIDATED = 'VALIDATED', // Validé par cadre/chef (verrouillé)
  PUBLISHED = 'PUBLISHED', // Publié et visible par le staff
  ARCHIVED = 'ARCHIVED', // Archivé (historique)
}
```

### 1.2 Règles de Transition

| État Source | État Cible | Rôle Autorisé                          | Modifiable ?                       |
| ----------- | ---------- | -------------------------------------- | ---------------------------------- |
| DRAFT       | SUBMITTED  | ADMIN_LOCAL                            | ✅ Oui                             |
| SUBMITTED   | VALIDATED  | ADMIN_LOCAL, CADRE_SANTE, CHEF_SERVICE | ❌ Non                             |
| VALIDATED   | PUBLISHED  | ADMIN_LOCAL, CADRE_SANTE               | ❌ Non                             |
| PUBLISHED   | ARCHIVED   | ADMIN_LOCAL                            | ❌ Non                             |
| \*          | CANCELLED  | ADMIN_LOCAL                            | Selon état source                  |
| SUBMITTED   | DRAFT      | ADMIN_LOCAL                            | ✅ Oui (retour)                    |
| VALIDATED   | DRAFT      | ADMIN_LOCAL                            | ✅ Oui (retour avec justification) |

**Règle absolue** : Un planning `VALIDATED` ou `PUBLISHED` ne peut plus être modifié directement. Toute modification nécessite un retour à `DRAFT` avec justification.

---

## 2️⃣ TRAÇABILITÉ & AUDIT MÉDICO-LÉGAL

### 2.1 Entité ScheduleAuditLog

```typescript
@Entity('schedule_audit_logs')
@Index('IDX_AUDIT_SCHEDULE', ['schedule'])
@Index('IDX_AUDIT_DATE', ['createdAt'])
@Index('IDX_AUDIT_USER', ['userId'])
export class ScheduleAuditLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'uuid', unique: true, nullable: false })
  publicId!: string;

  // Référence au planning
  @ManyToOne(() => PeriodicSchedule, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'scheduleId' })
  schedule!: PeriodicSchedule;

  @Column({ name: 'scheduleId', nullable: false })
  scheduleId!: number;

  // Qui a fait l'action
  @Column({ name: 'userId', nullable: false })
  userId!: number;

  @Column({ type: 'varchar', length: 100 })
  userEmail!: string;

  @Column({ type: 'varchar', length: 50 })
  userRole!: string; // StaffRole

  @Column({ type: 'varchar', length: 100, nullable: true })
  staffName?: string; // Nom complet du staff

  // Action effectuée
  @Column({
    type: 'enum',
    enum: AuditAction,
    nullable: false,
  })
  action!: AuditAction;

  // Contexte
  @Column({ type: 'varchar', length: 50, nullable: true })
  entityType?: string; // 'SCHEDULE', 'DAILY_ASSIGNMENT', 'SLOT', 'BLOC', etc.

  @Column({ type: 'int', nullable: true })
  entityId?: number;

  @Column({ type: 'date', nullable: true })
  affectedDate?: Date; // Date du jour affecté (si applicable)

  // Données avant/après (JSON diff minimal)
  @Column({ type: 'jsonb', nullable: true })
  beforeData?: any;

  @Column({ type: 'jsonb', nullable: true })
  afterData?: any;

  // Justification (obligatoire pour certaines actions)
  @Column({ type: 'text', nullable: true })
  justification?: string;

  // IP et user agent (sécurité)
  @Column({ type: 'varchar', length: 45, nullable: true })
  ipAddress?: string;

  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

export enum AuditAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  SUBMIT = 'SUBMIT',
  VALIDATE = 'VALIDATE',
  PUBLISH = 'PUBLISH',
  ARCHIVE = 'ARCHIVE',
  CANCEL = 'CANCEL',
  APPLY_PATTERN = 'APPLY_PATTERN',
  ADD_ASSIGNMENT = 'ADD_ASSIGNMENT',
  REMOVE_ASSIGNMENT = 'REMOVE_ASSIGNMENT',
  REPLACE_STAFF = 'REPLACE_STAFF',
}
```

### 2.2 Service d'Audit

```typescript
@Injectable()
export class ScheduleAuditService {
  constructor(
    @InjectRepository(ScheduleAuditLog)
    private readonly auditLogRepository: Repository<ScheduleAuditLog>,
  ) {}

  async logAction(
    schedule: PeriodicSchedule,
    staff: Staff,
    action: AuditAction,
    context: {
      entityType?: string;
      entityId?: number;
      affectedDate?: Date;
      beforeData?: any;
      afterData?: any;
      justification?: string;
      ipAddress?: string;
      userAgent?: string;
    },
  ): Promise<ScheduleAuditLog> {
    const log = this.auditLogRepository.create({
      schedule,
      scheduleId: schedule.id,
      userId: staff.user.id,
      userEmail: staff.user.email,
      userRole: staff.role,
      staffName: `${staff.prenom} ${staff.nom}`,
      action,
      ...context,
    });

    return this.auditLogRepository.save(log);
  }

  async getAuditTrail(
    scheduleId: number,
    filters?: {
      action?: AuditAction;
      userId?: number;
      dateFrom?: Date;
      dateTo?: Date;
    },
  ): Promise<ScheduleAuditLog[]> {
    const query = this.auditLogRepository
      .createQueryBuilder('log')
      .where('log.scheduleId = :scheduleId', { scheduleId })
      .orderBy('log.createdAt', 'DESC');

    if (filters?.action) {
      query.andWhere('log.action = :action', { action: filters.action });
    }
    if (filters?.userId) {
      query.andWhere('log.userId = :userId', { userId: filters.userId });
    }
    if (filters?.dateFrom) {
      query.andWhere('log.createdAt >= :dateFrom', {
        dateFrom: filters.dateFrom,
      });
    }
    if (filters?.dateTo) {
      query.andWhere('log.createdAt <= :dateTo', { dateTo: filters.dateTo });
    }

    return query.getMany();
  }
}
```

---

## 3️⃣ RESPONSABILITÉ MÉDICALE & CHAÎNE DE DÉCISION

### 3.1 Extension de PeriodicSchedule

```typescript
@Entity('periodic_schedules')
export class PeriodicSchedule {
  // ... champs existants ...

  // ⭐ Validation officielle
  @ManyToOne(() => Staff, { nullable: true })
  @JoinColumn({ name: 'validatedById' })
  validatedBy?: Staff;

  @Column({ name: 'validatedById', nullable: true })
  validatedById?: number;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  validationNotes?: string; // Justification de la validation

  // ⭐ Publication
  @ManyToOne(() => Staff, { nullable: true })
  @JoinColumn({ name: 'publishedById' })
  publishedBy?: Staff;

  @Column({ name: 'publishedById', nullable: true })
  publishedById?: number;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt?: Date;
}
```

### 3.2 Rôles de Validation

```typescript
// Rôles autorisés à valider
const VALIDATION_ROLES = [
  StaffRole.ADMIN_LOCAL,
  StaffRole.CADRE_SANTE, // ⭐ À ajouter si nécessaire
  StaffRole.CHEF_SERVICE, // ⭐ À ajouter si nécessaire
];

// Rôles autorisés à publier
const PUBLICATION_ROLES = [StaffRole.ADMIN_LOCAL, StaffRole.CADRE_SANTE];
```

---

## 4️⃣ RÈGLES HUMAINES OFFICIELLES CHU

### 4.1 Règles Bloquantes (Interdictions)

```typescript
export enum ValidationRuleType {
  BLOCKING = 'BLOCKING', // Bloque la validation
  WARNING = 'WARNING', // Avertit mais n'empêche pas
}

export interface ValidationRule {
  code: string;
  type: ValidationRuleType;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

@Injectable()
export class ScheduleHumanRulesService {
  /**
   * Règle 1: Garde (C) → interdit le créneau A le lendemain
   */
  validateGardeToMatinConflict(
    staffId: number,
    date: Date,
    schedules: PeriodicSchedule[],
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];

    // Chercher si le staff a une garde (C) à la date donnée
    const hasGarde = this.hasSlotOnDate(
      staffId,
      date,
      ScheduleSlotCode.C,
      schedules,
    );

    if (hasGarde) {
      const nextDay = addDays(date, 1);
      const hasMatinNextDay = this.hasSlotOnDate(
        staffId,
        nextDay,
        ScheduleSlotCode.A,
        schedules,
      );

      if (hasMatinNextDay) {
        rules.push({
          code: 'GARDE_MATIN_CONFLICT',
          type: ValidationRuleType.BLOCKING,
          message: `Le staff ne peut pas avoir une garde (C) le ${format(date, 'dd/MM/yyyy')} et un créneau Matin (A) le ${format(nextDay, 'dd/MM/yyyy')}`,
          severity: 'ERROR',
        });
      }
    }

    return rules;
  }

  /**
   * Règle 2: AB + autre créneau le même jour → interdit
   */
  validateABConflict(
    staffId: number,
    date: Date,
    schedules: PeriodicSchedule[],
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];

    const slots = this.getStaffSlotsOnDate(staffId, date, schedules);
    const hasAB = slots.some((s) => s.code === ScheduleSlotCode.AB);
    const hasOther = slots.some((s) => s.code !== ScheduleSlotCode.AB);

    if (hasAB && hasOther) {
      rules.push({
        code: 'AB_MULTIPLE_SLOTS',
        type: ValidationRuleType.BLOCKING,
        message: `Le staff ne peut pas avoir un créneau Journée (AB) et un autre créneau le même jour`,
        severity: 'ERROR',
      });
    }

    return rules;
  }

  /**
   * Règle 3: Deux blocs opératoires simultanés → interdit
   */
  validateMultipleBlocsConflict(
    staffId: number,
    date: Date,
    schedules: PeriodicSchedule[],
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];

    const blocs = this.getStaffBlocsOnDate(staffId, date, schedules);

    if (blocs.length > 1) {
      rules.push({
        code: 'MULTIPLE_BLOCS',
        type: ValidationRuleType.BLOCKING,
        message: `Le staff ne peut pas être assigné à plusieurs blocs opératoires le même jour`,
        severity: 'ERROR',
      });
    }

    return rules;
  }

  /**
   * Règle 4: Superviseur absent ou non qualifié → interdit
   */
  validateSupervisorQualification(
    slot: ScheduleSlot,
    staff: Staff,
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];

    // Vérifier que le superviseur a les qualifications nécessaires
    // (à adapter selon vos règles métier)
    if (!staff.isActive || staff.role === StaffRole.SECRETAIRE) {
      rules.push({
        code: 'INVALID_SUPERVISOR',
        type: ValidationRuleType.BLOCKING,
        message: `Le superviseur assigné n'est pas qualifié pour ce créneau`,
        severity: 'ERROR',
      });
    }

    return rules;
  }
}
```

### 4.2 Warnings (Non Bloquants)

```typescript
@Injectable()
export class ScheduleHumanRulesService {
  /**
   * Warning 1: +48h cumulées / semaine
   */
  validateWeeklyHours(
    staffId: number,
    weekStart: Date,
    schedules: PeriodicSchedule[],
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];
    const weekEnd = addDays(weekStart, 6);

    const totalHours = this.calculateWeeklyHours(
      staffId,
      weekStart,
      weekEnd,
      schedules,
    );

    if (totalHours > 48) {
      rules.push({
        code: 'WEEKLY_HOURS_EXCEEDED',
        type: ValidationRuleType.WARNING,
        message: `Le staff dépasse 48h de travail cette semaine (${totalHours}h)`,
        severity: 'WARNING',
      });
    }

    return rules;
  }

  /**
   * Warning 2: 2 gardes / semaine
   */
  validateWeeklyGardes(
    staffId: number,
    weekStart: Date,
    schedules: PeriodicSchedule[],
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];
    const weekEnd = addDays(weekStart, 6);

    const gardeCount = this.countGardesInPeriod(
      staffId,
      weekStart,
      weekEnd,
      schedules,
    );

    if (gardeCount >= 2) {
      rules.push({
        code: 'WEEKLY_GARDES_EXCEEDED',
        type: ValidationRuleType.WARNING,
        message: `Le staff a ${gardeCount} garde(s) cette semaine (recommandation: max 1)`,
        severity: 'WARNING',
      });
    }

    return rules;
  }

  /**
   * Warning 3: 6 jours consécutifs travaillés
   */
  validateConsecutiveDays(
    staffId: number,
    date: Date,
    schedules: PeriodicSchedule[],
  ): ValidationRule[] {
    const rules: ValidationRule[] = [];

    const consecutiveDays = this.countConsecutiveWorkingDays(
      staffId,
      date,
      schedules,
    );

    if (consecutiveDays >= 6) {
      rules.push({
        code: 'CONSECUTIVE_DAYS_EXCEEDED',
        type: ValidationRuleType.WARNING,
        message: `Le staff travaille ${consecutiveDays} jours consécutifs (recommandation: max 5)`,
        severity: 'WARNING',
      });
    }

    return rules;
  }
}
```

### 4.3 Entité pour Stocker les Warnings

```typescript
@Entity('schedule_validation_warnings')
@Index('IDX_WARNING_SCHEDULE', ['schedule'])
@Index('IDX_WARNING_STAFF', ['staffId'])
export class ScheduleValidationWarning {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => PeriodicSchedule, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'scheduleId' })
  schedule!: PeriodicSchedule;

  @Column({ name: 'scheduleId', nullable: false })
  scheduleId!: number;

  @Column({ name: 'staffId', nullable: true })
  staffId?: number; // Si warning spécifique à un staff

  @Column({ type: 'date', nullable: true })
  affectedDate?: Date; // Si warning spécifique à un jour

  @Column({ type: 'varchar', length: 50 })
  ruleCode!: string; // Code de la règle (ex: 'WEEKLY_HOURS_EXCEEDED')

  @Column({ type: 'varchar', length: 20 })
  severity!: string; // 'ERROR' | 'WARNING'

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: any; // Données supplémentaires (heures, dates, etc.)

  @CreateDateColumn()
  createdAt!: Date;
}
```

---

## 5️⃣ UI INSTITUTIONNELLE CHU

### 5.1 ÉCRAN 1 – Planning Global (Cadre)

**Composant**: `ScheduleGridCHU` (existant, à enrichir)

**Fonctionnalités**:

- Tableau staff × jours
- Codes A/B/C/AB colorés
- Icônes warning (⚠️) pour chaque violation
- Badge d'état du planning (DRAFT / SUBMITTED / VALIDATED / PUBLISHED)
- Filtres par département, période, statut
- Export PDF

### 5.2 ÉCRAN 2 – Édition Jour

**Composant**: `DaySlotEditorDialog` (existant, à enrichir)

**Fonctionnalités**:

- Liste verticale des créneaux
- Superviseur obligatoire (validation en temps réel)
- Collaborateurs par créneau
- Affichage des warnings en temps réel
- Blocage de la sauvegarde si erreurs bloquantes
- Justification obligatoire pour certaines actions

### 5.3 ÉCRAN 3 – Vue Staff

**Composant**: `MySchedulePage` (existant, à enrichir)

**Fonctionnalités**:

- Lecture seule
- Aujourd'hui / Semaine / Mois
- Badge "Planning validé" si PUBLISHED
- Affichage des créneaux/blocs assignés
- Historique des modifications (si autorisé)

### 5.4 ÉCRAN 4 – Historique & Audit

**Composant**: `ScheduleAuditPage` (NOUVEAU)

**Fonctionnalités**:

- Liste des modifications (qui, quoi, quand)
- Filtrable par jour / staff / action
- Export CSV/PDF
- Diff avant/après
- Recherche par texte

---

## 6️⃣ EXPORTS OFFICIELS

### 6.1 Service d'Export PDF

```typescript
@Injectable()
export class ScheduleExportService {
  async generateWeeklyPDF(
    schedule: PeriodicSchedule,
    options: {
      includeSignatures?: boolean;
      includeWarnings?: boolean;
    },
  ): Promise<Buffer> {
    // Utiliser une bibliothèque comme pdfkit ou puppeteer
    // Générer un PDF avec:
    // - En-tête institutionnel
    // - Tableau staff × jours
    // - Codes colorés
    // - Warnings
    // - Zone de signatures (Cadre de santé, Chef de service)
    // - Cachet institutionnel
  }
}
```

### 6.2 Structure du PDF

```
┌─────────────────────────────────────────┐
│  [LOGO CHU]  PLANNING HEBDOMADAIRE     │
│  Service: [Département]                │
│  Période: [Date début] - [Date fin]    │
│  Statut: VALIDATED / PUBLISHED         │
├─────────────────────────────────────────┤
│  [Tableau Staff × Jours]               │
│  Codes: A (Matin), B (Midi), C (Garde) │
│  AB (Journée)                          │
├─────────────────────────────────────────┤
│  ⚠️ WARNINGS                           │
│  - Staff X: 50h cette semaine          │
│  - Staff Y: 2 gardes cette semaine     │
├─────────────────────────────────────────┤
│  SIGNATURES                             │
│  Cadre de santé: ___________            │
│  Chef de service: ___________           │
│  Date: ___________                     │
│  [Cachet institutionnel]                │
└─────────────────────────────────────────┘
```

---

## 7️⃣ RÈGLES TECHNIQUES STRICTES

### 7.1 Backend = Source de Vérité Unique

**Interdictions**:

- ❌ Aucun calcul métier dans le frontend
- ❌ Aucune logique de validation dans les composants React
- ❌ Aucune règle de transition d'état côté client

**Obligations**:

- ✅ Toutes les validations dans les services backend
- ✅ DTOs stricts avec validation class-validator
- ✅ Transactions DB atomiques pour les opérations critiques
- ✅ Services testés unitairement

### 7.2 Architecture des Services

```typescript
// Structure recommandée
PeriodicScheduleService
  ├── CRUD basique
  ├── Transitions d'état (submit, validate, publish)
  └── Délégation à:
      ├── ScheduleValidationService (règles métier)
      ├── ScheduleHumanRulesService (règles humaines)
      ├── ScheduleAuditService (traçabilité)
      └── ScheduleExportService (exports)
```

### 7.3 DTOs Stricts

```typescript
export class SubmitScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;

  @IsString()
  @IsOptional()
  justification?: string;
}

export class ValidateScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;

  @IsString()
  @IsNotEmpty()
  validationNotes!: string; // Obligatoire
}

export class PublishScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;
}
```

### 7.4 Transactions Atomiques

```typescript
async submitSchedule(
  scheduleId: number,
  staff: Staff,
  dto: SubmitScheduleDto,
): Promise<PeriodicSchedule> {
  return this.dataSource.transaction(async (manager) => {
    // 1. Vérifier les permissions
    // 2. Vérifier l'état actuel
    // 3. Valider les règles métier
    // 4. Changer le statut
    // 5. Enregistrer l'audit
    // 6. Retourner le planning mis à jour
  });
}
```

---

## 8️⃣ PLAN D'IMPLÉMENTATION

### Phase 1: Backend - Gouvernance (Priorité 1)

1. ✅ Étendre `ScheduleStatus` avec SUBMITTED, VALIDATED, PUBLISHED, ARCHIVED
2. ✅ Créer entité `ScheduleAuditLog`
3. ✅ Créer service `ScheduleAuditService`
4. ✅ Ajouter `validatedBy`, `validatedAt`, `publishedBy`, `publishedAt` à `PeriodicSchedule`
5. ✅ Créer service `ScheduleHumanRulesService`
6. ✅ Créer entité `ScheduleValidationWarning`
7. ✅ Implémenter règles bloquantes (garde→matin, AB+autre, etc.)
8. ✅ Implémenter warnings (48h/semaine, 2 gardes/semaine, etc.)
9. ✅ Créer service de transition d'état avec validation
10. ✅ Migration DB

### Phase 2: Backend - Services Métier (Priorité 2)

1. ✅ Intégrer `ScheduleAuditService` dans toutes les opérations
2. ✅ Intégrer `ScheduleHumanRulesService` dans la validation
3. ✅ Créer endpoints pour transitions d'état
4. ✅ Créer endpoint pour récupérer l'audit trail
5. ✅ Créer endpoint pour récupérer les warnings

### Phase 3: Frontend - UI Gouvernance (Priorité 3)

1. ✅ Adapter `ScheduleGridCHU` pour afficher statuts et warnings
2. ✅ Adapter `DaySlotEditorDialog` pour afficher warnings en temps réel
3. ✅ Adapter `MySchedulePage` pour badge "Planning validé"
4. ✅ Créer `ScheduleAuditPage` pour l'historique
5. ✅ Créer composants pour transitions d'état (boutons submit/validate/publish)
6. ✅ Adapter `ScheduleDetailsPage` pour afficher la chaîne de validation

### Phase 4: Frontend - Exports (Priorité 4)

1. ✅ Créer service d'export PDF
2. ✅ Créer endpoint backend pour générer PDF
3. ✅ Ajouter bouton d'export dans `ScheduleDetailsPage`
4. ✅ Intégrer signatures et cachet

### Phase 5: Tests & Documentation (Priorité 5)

1. ✅ Tests unitaires pour `ScheduleHumanRulesService`
2. ✅ Tests unitaires pour `ScheduleAuditService`
3. ✅ Tests d'intégration pour transitions d'état
4. ✅ Documentation API (Swagger)
5. ✅ Guide utilisateur pour les cadres

---

## 9️⃣ CHECKLIST CONFORMITÉ CHU

### 9.1 Gouvernance

- [ ] États du planning définis et documentés
- [ ] Règles de transition implémentées et testées
- [ ] Permissions par rôle vérifiées
- [ ] Impossible de modifier un planning VALIDATED/PUBLISHED sans justification

### 9.2 Traçabilité

- [ ] Toutes les actions enregistrées dans `ScheduleAuditLog`
- [ ] Diff avant/après stocké pour chaque modification
- [ ] IP et user agent enregistrés
- [ ] Export de l'audit trail disponible
- [ ] Rétention des logs conforme (RGPD si applicable)

### 9.3 Responsabilité Médicale

- [ ] Validateur identifié (`validatedBy`, `validatedAt`)
- [ ] Publication identifiée (`publishedBy`, `publishedAt`)
- [ ] Superviseur obligatoire pour chaque créneau/bloc
- [ ] Qualifications vérifiées

### 9.4 Règles Humaines

- [ ] Règles bloquantes implémentées et testées
- [ ] Warnings implémentés et affichés
- [ ] Calcul des heures hebdomadaires correct
- [ ] Détection des gardes multiples
- [ ] Détection des jours consécutifs

### 9.5 UI Institutionnelle

- [ ] ÉCRAN 1: Planning global avec statuts et warnings
- [ ] ÉCRAN 2: Édition jour avec validation temps réel
- [ ] ÉCRAN 3: Vue staff avec badge "Planning validé"
- [ ] ÉCRAN 4: Historique & audit fonctionnel

### 9.6 Exports

- [ ] Export PDF hebdomadaire fonctionnel
- [ ] Export PDF mensuel fonctionnel
- [ ] Zone de signatures présente
- [ ] Cachet institutionnel intégré
- [ ] Warnings inclus dans le PDF
- [ ] Format conforme aux standards CHU

### 9.7 Règles Techniques

- [ ] Aucun calcul métier dans le frontend
- [ ] Toutes les validations dans le backend
- [ ] DTOs stricts avec class-validator
- [ ] Transactions DB atomiques
- [ ] Services testés unitairement
- [ ] Documentation API complète

---

## 🔟 RISQUES ET LIMITES CONNUS

### 10.1 Risques Techniques

**Risque 1: Performance des validations**

- **Description**: Les validations de règles humaines peuvent être coûteuses sur de grandes périodes (mois)
- **Impact**: Latence lors de la soumission/validation
- **Mitigation**:
  - Cache des résultats de validation
  - Validation asynchrone pour les warnings
  - Indexation DB optimale

**Risque 2: Volume d'audit logs**

- **Description**: Accumulation rapide des logs d'audit
- **Impact**: Croissance DB, performance des requêtes
- **Mitigation**:
  - Archivage automatique après X mois
  - Compression des logs anciens
  - Partitionnement par date

**Risque 3: Concurrence lors des modifications**

- **Description**: Plusieurs admins modifiant simultanément
- **Impact**: Perte de données, incohérences
- **Mitigation**:
  - Optimistic locking (version field)
  - Transactions DB
  - Notifications en temps réel

### 10.2 Risques Métier

**Risque 1: Validation par erreur**

- **Description**: Un planning avec erreurs validé par erreur
- **Impact**: Planning publié avec problèmes
- **Mitigation**:
  - Double validation obligatoire
  - Liste de warnings visible avant validation
  - Possibilité de retour à DRAFT avec justification

**Risque 2: Règles humaines trop strictes**

- **Description**: Règles bloquantes empêchant des situations légitimes
- **Impact**: Blocage de plannings valides
- **Mitigation**:
  - Règles configurables par établissement
  - Possibilité de dérogation avec justification
  - Warnings plutôt que blocages quand possible

**Risque 3: Traçabilité insuffisante**

- **Description**: Logs d'audit incomplets ou perdus
- **Impact**: Impossibilité de prouver les modifications en cas de litige
- **Mitigation**:
  - Sauvegarde automatique des logs
  - Export régulier des audits
  - Réplication DB

### 10.3 Limites Connues

**Limite 1: Calcul des heures**

- **Description**: Le calcul des heures hebdomadaires est approximatif (basé sur créneaux, pas heures réelles)
- **Impact**: Warnings potentiellement imprécis
- **Note**: À améliorer avec un système de plages horaires précises

**Limite 2: Validation multi-départements**

- **Description**: Un staff peut être assigné dans plusieurs départements simultanément
- **Impact**: Les validations ne couvrent qu'un département à la fois
- **Note**: Nécessite une vue globale cross-départements

**Limite 3: Gestion des remplacements**

- **Description**: Remplacement de staff en urgence après publication
- **Impact**: Nécessite un retour à DRAFT ou un système de modifications exceptionnelles
- **Note**: À implémenter avec workflow spécifique

---

## 1️⃣1️⃣ ARCHITECTURE CIBLE MISE À JOUR

### 11.1 Schéma de Base de Données

```
periodic_schedules
├── id (PK)
├── public_id (UUID, unique)
├── userId (FK → users)
├── periodType (WEEKLY | MONTHLY)
├── startDate, endDate
├── type (PERMANENCE | GARDE | BLOC_OPERATOIRE)
├── departmentId (FK → departments)
├── status (DRAFT | SUBMITTED | VALIDATED | PUBLISHED | ARCHIVED | CANCELLED)
├── validatedById (FK → staff, nullable)
├── validatedAt (timestamp, nullable)
├── validationNotes (text, nullable)
├── publishedById (FK → staff, nullable)
├── publishedAt (timestamp, nullable)
├── createdByStaffId (FK → staff)
└── notes (text, nullable)

schedule_audit_logs (NOUVEAU)
├── id (PK)
├── public_id (UUID, unique)
├── scheduleId (FK → periodic_schedules)
├── userId (FK → users)
├── userEmail, userRole, staffName
├── action (CREATE | UPDATE | DELETE | SUBMIT | VALIDATE | PUBLISH | ...)
├── entityType, entityId, affectedDate
├── beforeData (JSONB)
├── afterData (JSONB)
├── justification (text, nullable)
├── ipAddress, userAgent
└── createdAt

schedule_validation_warnings (NOUVEAU)
├── id (PK)
├── scheduleId (FK → periodic_schedules)
├── staffId (FK → staff, nullable)
├── affectedDate (date, nullable)
├── ruleCode (varchar)
├── severity (ERROR | WARNING)
├── message (text)
├── metadata (JSONB, nullable)
└── createdAt

periodic_daily_assignments
├── id (PK)
├── periodicScheduleId (FK → periodic_schedules)
├── date
└── (relations vers slots et blocs)

schedule_slots
├── id (PK)
├── dailyAssignmentId (FK → periodic_daily_assignments)
├── code (A | B | C | AB)
├── supervisorId (FK → staff, obligatoire)
└── (relations vers staffAssignments)

bloc_assignments
├── id (PK)
├── dailyAssignmentId (FK → periodic_daily_assignments)
├── blocNumber (BLOC_1 | BLOC_2 | ...)
├── supervisorId (FK → staff, obligatoire)
└── (relations vers staffAssignments)
```

### 11.2 Services Backend

```
ScheduleModule
├── PeriodicScheduleService
│   ├── CRUD basique
│   ├── submitSchedule() → DRAFT → SUBMITTED
│   ├── validateSchedule() → SUBMITTED → VALIDATED
│   ├── publishSchedule() → VALIDATED → PUBLISHED
│   ├── archiveSchedule() → PUBLISHED → ARCHIVED
│   └── cancelSchedule() → * → CANCELLED
│
├── ScheduleValidationService (existant, à enrichir)
│   ├── validateDayConflicts()
│   ├── validateSupervisorQualification()
│   └── validateStaffBelongsToUser()
│
├── ScheduleHumanRulesService (NOUVEAU)
│   ├── validateGardeToMatinConflict()
│   ├── validateABConflict()
│   ├── validateMultipleBlocsConflict()
│   ├── validateWeeklyHours()
│   ├── validateWeeklyGardes()
│   └── validateConsecutiveDays()
│
├── ScheduleAuditService (NOUVEAU)
│   ├── logAction()
│   ├── getAuditTrail()
│   └── exportAuditLogs()
│
└── ScheduleExportService (NOUVEAU)
    ├── generateWeeklyPDF()
    ├── generateMonthlyPDF()
    └── generateAuditReport()
```

### 11.3 Endpoints API

```
GET    /schedules                    # Liste (filtrable par statut)
GET    /schedules/:id                # Détails
POST   /schedules                    # Créer (ADMIN_LOCAL)
PATCH  /schedules/:id                # Modifier (si DRAFT)
DELETE /schedules/:id               # Supprimer (si DRAFT)

POST   /schedules/:id/submit         # Soumettre (DRAFT → SUBMITTED)
POST   /schedules/:id/validate       # Valider (SUBMITTED → VALIDATED)
POST   /schedules/:id/publish        # Publier (VALIDATED → PUBLISHED)
POST   /schedules/:id/archive        # Archiver (PUBLISHED → ARCHIVED)
POST   /schedules/:id/cancel         # Annuler (* → CANCELLED)
POST   /schedules/:id/revert         # Retour à DRAFT (avec justification)

GET    /schedules/:id/audit          # Historique des modifications
GET    /schedules/:id/warnings       # Liste des warnings
GET    /schedules/:id/validation     # Résultat de validation complète

GET    /schedules/:id/export/pdf     # Export PDF
GET    /schedules/:id/export/audit   # Export audit CSV/PDF
```

---

## 1️⃣2️⃣ NOUVELLES ENTITÉS & DTOs

### 12.1 Entités Backend

**ScheduleAuditLog** (voir section 2.1)

**ScheduleValidationWarning** (voir section 4.3)

**Extension de PeriodicSchedule** (voir section 3.1)

### 12.2 DTOs Backend

```typescript
// Soumission
export class SubmitScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  justification?: string;
}

// Validation
export class ValidateScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;

  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(1000)
  validationNotes!: string; // Obligatoire
}

// Publication
export class PublishScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;
}

// Retour à DRAFT
export class RevertScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;

  @IsString()
  @IsNotEmpty()
  @MinLength(20)
  @MaxLength(1000)
  justification!: string; // Obligatoire pour retour
}

// Export
export class ExportScheduleDto {
  @IsNumber()
  @IsNotEmpty()
  scheduleId!: number;

  @IsEnum(['WEEKLY', 'MONTHLY'])
  format!: 'WEEKLY' | 'MONTHLY';

  @IsBoolean()
  @IsOptional()
  includeSignatures?: boolean;

  @IsBoolean()
  @IsOptional()
  includeWarnings?: boolean;
}
```

### 12.3 Types Frontend

```typescript
// Extension de ScheduleStatus
export enum ScheduleStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  VALIDATED = 'VALIDATED',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

// Extension de PeriodicSchedule
export interface PeriodicSchedule {
  // ... champs existants ...
  validatedBy?: StaffSummary;
  validatedAt?: string;
  validationNotes?: string;
  publishedBy?: StaffSummary;
  publishedAt?: string;
}

// Nouveau: Audit Log
export interface ScheduleAuditLog {
  id: number;
  publicId: string;
  scheduleId: number;
  userId: number;
  userEmail: string;
  userRole: string;
  staffName?: string;
  action: AuditAction;
  entityType?: string;
  entityId?: number;
  affectedDate?: string;
  beforeData?: any;
  afterData?: any;
  justification?: string;
  createdAt: string;
}

export enum AuditAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  SUBMIT = 'SUBMIT',
  VALIDATE = 'VALIDATE',
  PUBLISH = 'PUBLISH',
  ARCHIVE = 'ARCHIVE',
  CANCEL = 'CANCEL',
  APPLY_PATTERN = 'APPLY_PATTERN',
  ADD_ASSIGNMENT = 'ADD_ASSIGNMENT',
  REMOVE_ASSIGNMENT = 'REMOVE_ASSIGNMENT',
  REPLACE_STAFF = 'REPLACE_STAFF',
}

// Nouveau: Validation Warning
export interface ScheduleValidationWarning {
  id: number;
  scheduleId: number;
  staffId?: number;
  affectedDate?: string;
  ruleCode: string;
  severity: 'ERROR' | 'WARNING';
  message: string;
  metadata?: any;
  createdAt: string;
}

// Résultat de validation
export interface ScheduleValidationResult {
  isValid: boolean;
  errors: ScheduleValidationWarning[];
  warnings: ScheduleValidationWarning[];
  canSubmit: boolean;
  canValidate: boolean;
  canPublish: boolean;
}
```

---

## 1️⃣3️⃣ ADAPTATIONS UI ÉCRAN PAR ÉCRAN

### 13.1 ÉCRAN 1 – Planning Global (`ScheduleGridCHU`)

**Modifications**:

```typescript
// Ajouter dans le header
<Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
  <Chip
    label={scheduleStatusLabels[schedule.status]}
    color={getStatusColor(schedule.status)}
    icon={getStatusIcon(schedule.status)}
  />
  {schedule.validatedBy && (
    <Chip
      label={`Validé par ${schedule.validatedBy.prenom} ${schedule.validatedBy.nom}`}
      size="small"
      variant="outlined"
    />
  )}
</Box>

// Dans chaque cellule (staff × jour)
{hasWarning && (
  <Tooltip title={warning.message}>
    <WarningIcon color="warning" fontSize="small" />
  </Tooltip>
)}

// Actions selon le statut
{schedule.status === 'DRAFT' && (
  <Button onClick={handleSubmit}>Soumettre</Button>
)}
{schedule.status === 'SUBMITTED' && canValidate && (
  <Button onClick={handleValidate}>Valider</Button>
)}
{schedule.status === 'VALIDATED' && canPublish && (
  <Button onClick={handlePublish}>Publier</Button>
)}
```

### 13.2 ÉCRAN 2 – Édition Jour (`DaySlotEditorDialog`)

**Modifications**:

```typescript
// Validation en temps réel
const [validationResult, setValidationResult] = useState<ScheduleValidationResult | null>(null);

useEffect(() => {
  if (scheduleId && date) {
    validateDayAssignment(scheduleId, date).then(setValidationResult);
  }
}, [scheduleId, date, slots, blocs]);

// Affichage des erreurs/warnings
{validationResult?.errors.map(error => (
  <Alert severity="error" key={error.id}>
    {error.message}
  </Alert>
))}

{validationResult?.warnings.map(warning => (
  <Alert severity="warning" key={warning.id}>
    {warning.message}
  </Alert>
))}

// Blocage si erreurs
<Button
  disabled={!validationResult?.isValid || schedule.status !== 'DRAFT'}
  onClick={handleSave}
>
  Enregistrer
</Button>
```

### 13.3 ÉCRAN 3 – Vue Staff (`MySchedulePage`)

**Modifications**:

```typescript
// Badge "Planning validé"
{schedule.status === 'PUBLISHED' && (
  <Chip
    label="Planning validé et publié"
    color="success"
    icon={<VerifiedIcon />}
    sx={{ mb: 2 }}
  />
)}

// Affichage des créneaux avec codes colorés
{assignments.map(assignment => (
  <Chip
    key={assignment.id}
    label={`${assignment.slotCode} - ${scheduleSlotCodeLabels[assignment.slotCode]}`}
    sx={{
      bgcolor: getSlotColor(assignment.slotCode),
      color: 'white',
    }}
  />
))}
```

### 13.4 ÉCRAN 4 – Historique & Audit (`ScheduleAuditPage` - NOUVEAU)

**Composant complet**:

```typescript
const ScheduleAuditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: auditLogs, isLoading } = useGetScheduleAuditQuery(Number(id));
  const [filters, setFilters] = useState({
    action: undefined as AuditAction | undefined,
    dateFrom: undefined as Date | undefined,
    dateTo: undefined as Date | undefined,
  });

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Historique des Modifications
      </Typography>

      {/* Filtres */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Action</InputLabel>
              <Select value={filters.action} onChange={...}>
                {Object.values(AuditAction).map(action => (
                  <MenuItem key={action} value={action}>
                    {auditActionLabels[action]}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          {/* Date filters */}
        </Grid>
      </Paper>

      {/* Liste */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Date/Heure</TableCell>
              <TableCell>Utilisateur</TableCell>
              <TableCell>Action</TableCell>
              <TableCell>Contexte</TableCell>
              <TableCell>Justification</TableCell>
              <TableCell>Diff</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {auditLogs?.map(log => (
              <TableRow key={log.id}>
                <TableCell>{format(new Date(log.createdAt), 'dd/MM/yyyy HH:mm')}</TableCell>
                <TableCell>
                  {log.staffName || log.userEmail}
                  <br />
                  <Typography variant="caption" color="text.secondary">
                    {log.userRole}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Chip label={auditActionLabels[log.action]} size="small" />
                </TableCell>
                <TableCell>
                  {log.entityType} {log.entityId && `#${log.entityId}`}
                  {log.affectedDate && (
                    <br />
                    <Typography variant="caption">
                      {format(new Date(log.affectedDate), 'dd/MM/yyyy')}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>{log.justification || '-'}</TableCell>
                <TableCell>
                  <Button size="small" onClick={() => showDiff(log)}>
                    Voir diff
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Export */}
      <Box sx={{ mt: 2 }}>
        <Button variant="outlined" onClick={handleExportCSV}>
          Exporter CSV
        </Button>
        <Button variant="outlined" onClick={handleExportPDF} sx={{ ml: 2 }}>
          Exporter PDF
        </Button>
      </Box>
    </Box>
  );
};
```

### 13.5 ÉCRAN 5 – Détails Planning (`ScheduleDetailsPage`)

**Modifications**:

```typescript
// Section "Chaîne de Validation"
<Paper sx={{ p: 2, mb: 2 }}>
  <Typography variant="h6" gutterBottom>
    Chaîne de Validation
  </Typography>
  <Timeline>
    <TimelineItem>
      <TimelineSeparator>
        <TimelineDot color="primary" />
        <TimelineConnector />
      </TimelineSeparator>
      <TimelineContent>
        <Typography variant="subtitle2">Créé</Typography>
        <Typography variant="caption">
          Par {schedule.createdByStaff.prenom} {schedule.createdByStaff.nom}
          <br />
          Le {format(new Date(schedule.createdAt), 'dd/MM/yyyy HH:mm')}
        </Typography>
      </TimelineContent>
    </TimelineItem>

    {schedule.status !== 'DRAFT' && (
      <TimelineItem>
        <TimelineSeparator>
          <TimelineDot color="success" />
          <TimelineConnector />
        </TimelineSeparator>
        <TimelineContent>
          <Typography variant="subtitle2">Soumis</Typography>
          <Typography variant="caption">
            Le {format(new Date(schedule.submittedAt), 'dd/MM/yyyy HH:mm')}
          </Typography>
        </TimelineContent>
      </TimelineItem>
    )}

    {schedule.validatedBy && (
      <TimelineItem>
        <TimelineSeparator>
          <TimelineDot color="success" />
          {schedule.publishedBy && <TimelineConnector />}
        </TimelineSeparator>
        <TimelineContent>
          <Typography variant="subtitle2">Validé</Typography>
          <Typography variant="caption">
            Par {schedule.validatedBy.prenom} {schedule.validatedBy.nom}
            <br />
            Le {format(new Date(schedule.validatedAt!), 'dd/MM/yyyy HH:mm')}
            {schedule.validationNotes && (
              <>
                <br />
                <Typography variant="caption" color="text.secondary">
                  {schedule.validationNotes}
                </Typography>
              </>
            )}
          </Typography>
        </TimelineContent>
      </TimelineItem>
    )}

    {schedule.publishedBy && (
      <TimelineItem>
        <TimelineSeparator>
          <TimelineDot color="success" />
        </TimelineSeparator>
        <TimelineContent>
          <Typography variant="subtitle2">Publié</Typography>
          <Typography variant="caption">
            Par {schedule.publishedBy.prenom} {schedule.publishedBy.nom}
            <br />
            Le {format(new Date(schedule.publishedAt!), 'dd/MM/yyyy HH:mm')}
          </Typography>
        </TimelineContent>
      </TimelineItem>
    )}
  </Timeline>
</Paper>

// Boutons d'action selon le statut
{schedule.status === 'DRAFT' && canSubmit && (
  <Button
    variant="contained"
    color="primary"
    onClick={handleSubmit}
    startIcon={<Send />}
  >
    Soumettre à validation
  </Button>
)}

{schedule.status === 'SUBMITTED' && canValidate && (
  <Button
    variant="contained"
    color="success"
    onClick={handleValidate}
    startIcon={<CheckCircle />}
  >
    Valider le planning
  </Button>
)}

{schedule.status === 'VALIDATED' && canPublish && (
  <Button
    variant="contained"
    color="success"
    onClick={handlePublish}
    startIcon={<Publish />}
  >
    Publier pour le staff
  </Button>
)}

// Export PDF
<Button
  variant="outlined"
  onClick={handleExportPDF}
  startIcon={<PictureAsPdf />}
  disabled={schedule.status !== 'PUBLISHED'}
>
  Exporter PDF
</Button>
```

---

## 1️⃣4️⃣ CONCLUSION

### 14.1 Objectif Atteint

À la fin de cette implémentation, le système de planning répondra à la description suivante :

> **"Ce planning est juridiquement traçable, validé médicalement, conforme aux pratiques CHU, et exploitable en production réelle."**

### 14.2 Points Clés

✅ **Gouvernance stricte** : États clairs, transitions contrôlées, permissions vérifiées

✅ **Traçabilité complète** : Chaque action enregistrée, diff avant/après, exportable

✅ **Responsabilité médicale** : Validateur identifié, superviseur obligatoire, chaîne de décision visible

✅ **Règles humaines** : Interdictions bloquantes, warnings visibles, calculs automatiques

✅ **UI institutionnelle** : 4 écrans dédiés, statuts visibles, warnings affichés

✅ **Exports officiels** : PDF avec signatures, cachet, warnings

✅ **Architecture robuste** : Backend = source de vérité, DTOs stricts, transactions atomiques

### 14.3 Prochaines Étapes

1. **Phase 1** : Implémenter la gouvernance backend (priorité absolue)
2. **Phase 2** : Intégrer l'audit et les règles humaines
3. **Phase 3** : Adapter l'UI pour afficher les statuts et warnings
4. **Phase 4** : Implémenter les exports PDF
5. **Phase 5** : Tests et documentation

### 14.4 Notes Finales

⚠️ **Important** : Cette architecture respecte les contraintes médico-légales et organisationnelles des CHU. Toute simplification ou modification doit être validée par un cadre de santé ou un responsable médical.

📋 **Documentation** : Ce document doit être maintenu à jour lors de toute évolution du système.

🔒 **Sécurité** : Les logs d'audit contiennent des informations sensibles. Respecter le RGPD et les politiques de sécurité de l'établissement.

---

**Document créé le** : 2025-01-02  
**Dernière mise à jour** : 2025-01-02  
**Version** : 1.0  
**Statut** : 📋 Architecture cible - Prêt pour implémentation
