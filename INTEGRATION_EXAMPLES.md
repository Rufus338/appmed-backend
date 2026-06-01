// INTEGRATION_EXAMPLES.md
# Exemples d'intégration du système d'abonnement

## Module Consultation

### Ajouter les imports
```typescript
// src/consultation/consultation.service.ts
import { SubscriptionPlanService } from '../subscription/services/subscription-plan.service';
import { QuotaUsageService } from '../subscription/services/quota-usage.service';
import { BadRequestException } from '@nestjs/common';

@Injectable()
export class ConsultationService {
  constructor(
    private readonly consultationRepo: Repository<Consultation>,
    private readonly planService: SubscriptionPlanService,
    private readonly quotaUsageService: QuotaUsageService,
    // ... autres dépendances
  ) {}
```

### Ajouter la vérification avant création
```typescript
async createConsultation(
  userId: number,
  dto: CreateConsultationDto,
): Promise<Consultation> {
  // 1. Récupérer le plan de l'utilisateur
  const plan = await this.planService.getPlanByName('starter'); // À adapter selon votre logique
  if (!plan) {
    const defaultPlan = await this.planService.getDefaultPlan();
    const plan = defaultPlan;
  }

  // 2. Vérifier le quota avant création
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'consultations',
  );

  if (!validation.allowed) {
    throw new BadRequestException({
      message: validation.message,
      code: 'QUOTA_CONSULTATIONS_EXCEEDED',
    });
  }

  // 3. Créer la consultation
  const consultation = this.consultationRepo.create(dto);
  consultation.userId = userId;
  await this.consultationRepo.save(consultation);

  // 4. Incrémenter le quota après succès
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'consultations',
  );

  return consultation;
}
```

---

## Module Hospitalization

### Ajouter les imports
```typescript
// src/hospitalization/hospitalization.service.ts
import { SubscriptionPlanService } from '../subscription/services/subscription-plan.service';
import { QuotaUsageService } from '../subscription/services/quota-usage.service';
import { BadRequestException } from '@nestjs/common';
```

### Ajouter la vérification
```typescript
async createHospitalization(
  userId: number,
  dto: CreateHospitalizationDto,
): Promise<Hospitalization> {
  // 1. Récupérer le plan
  const plan = await this.getPlanForUser(userId);

  // 2. Vérifier le quota
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'hospitalizations',
  );

  if (!validation.allowed) {
    throw new BadRequestException({
      message: validation.message,
      code: 'QUOTA_HOSPITALIZATIONS_EXCEEDED',
    });
  }

  // 3. Créer l'hospitalisation
  const hospitalization = this.hospitalizationRepo.create(dto);
  hospitalization.userId = userId;
  await this.hospitalizationRepo.save(hospitalization);

  // 4. Incrémenter le quota
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'hospitalizations',
  );

  return hospitalization;
}
```

---

## Module IA (Consultation)

### Ajouter les imports
```typescript
// src/ia/ia.service.ts
import { SubscriptionPlanService } from '../subscription/services/subscription-plan.service';
import { QuotaUsageService } from '../subscription/services/quota-usage.service';
import { QuotaExtensionService } from '../subscription/services/quota-extension.service';
import { BadRequestException } from '@nestjs/common';

@Injectable()
export class IaService {
  constructor(
    private readonly planService: SubscriptionPlanService,
    private readonly quotaUsageService: QuotaUsageService,
    private readonly quotaExtensionService: QuotaExtensionService,
    // ... autres dépendances
  ) {}
```

### Ajouter la logique de requête IA avec extensions
```typescript
async requestConsultationAI(
  userId: number,
  consultationId: number,
  prompt: string,
): Promise<IaResponse> {
  // 1. Récupérer le plan
  const plan = await this.getPlanForUser(userId);

  // 2. Vérifier les extensions actives en priorité
  const extensions = await this.quotaExtensionService.getActiveExtensions(userId);

  if (extensions.length > 0) {
    // Essayer d'utiliser une extension
    const extensionUsed = await this.quotaExtensionService.useIaRequest(userId);

    if (extensionUsed) {
      // Requête consommée depuis l'extension
      const response = await this.callAIModel(prompt);

      // Logger l'utilisation
      await this.trackingService.record('ia.consultation.requested', {
        userId,
        consultationId,
        source: 'extension',
        extensionUsed: true,
      });

      return response;
    }
  }

  // 3. Sinon, vérifier le quota du plan
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'ia_consultation',
  );

  if (!validation.allowed) {
    // Vérifier si des extensions sont disponibles à l'achat
    const extensionStatus = await this.quotaExtensionService.getExtensionStatus(userId);

    throw new BadRequestException({
      message: validation.message,
      code: 'QUOTA_IA_CONSULTATION_EXCEEDED',
      // Suggestion: acheter une extension
      suggestion: extensionStatus.remainingRequests === 0
        ? 'Achetez une extension IA (5$ = 100 requêtes)'
        : undefined,
    });
  }

  // 4. Appeler le modèle IA
  const response = await this.callAIModel(prompt);

  // 5. Incrémenter le quota après succès
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'ia_consultation',
  );

  return response;
}

// Variante pour IA Hospitalisation (follow-up)
async requestHospitalizationAI(
  userId: number,
  hospitalizationId: number,
  prompt: string,
): Promise<IaResponse> {
  const plan = await this.getPlanForUser(userId);

  // Même logique que ci-dessus, mais pour 'ia_hospitalisation'
  const extensions = await this.quotaExtensionService.getActiveExtensions(userId);

  if (extensions.length > 0) {
    const used = await this.quotaExtensionService.useIaRequest(userId);
    if (used) {
      return this.callAIModel(prompt);
    }
  }

  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'ia_hospitalisation', // Différent!
  );

  if (!validation.allowed) {
    throw new BadRequestException({
      message: validation.message,
      code: 'QUOTA_IA_HOSPITALISATION_EXCEEDED',
    });
  }

  const response = await this.callAIModel(prompt);
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'ia_hospitalisation',
  );

  return response;
}
```

---

## Module Staff (Création de staff)

### Ajouter la vérification
```typescript
// src/staff/staff.service.ts
async createStaff(
  userId: number,
  dto: CreateStaffDto,
): Promise<Staff> {
  // 1. Récupérer le plan
  const plan = await this.planService.getPlanByName('starter');

  // 2. Vérifier le quota de staff
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'staff',
  );

  if (!validation.allowed) {
    throw new BadRequestException({
      message: validation.message,
      code: 'QUOTA_STAFF_EXCEEDED',
    });
  }

  // 3. Créer le staff
  const staff = this.staffRepo.create(dto);
  staff.userId = userId;
  await this.staffRepo.save(staff);

  // 4. Incrémenter le quota
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'staff',
  );

  return staff;
}
```

---

## Module Patient (Création de patient)

### Ajouter la vérification
```typescript
// src/patient/patient.service.ts
async createPatient(
  userId: number,
  dto: CreatePatientDto,
): Promise<Patient> {
  // 1. Récupérer le plan
  const plan = await this.planService.getPlanByName('starter');

  // 2. Vérifier le quota de patients
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'patients',
  );

  if (!validation.allowed) {
    throw new BadRequestException({
      message: validation.message,
      code: 'QUOTA_PATIENTS_EXCEEDED',
    });
  }

  // 3. Créer le patient
  const patient = this.patientRepo.create(dto);
  patient.userId = userId;
  await this.patientRepo.save(patient);

  // 4. Incrémenter le quota
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'patients',
  );

  return patient;
}
```

---

## Ajouter la vérification de feature avant exposition

### Module Pharmacy
```typescript
// src/pharmacy/pharmacy.guard.ts
@Injectable()
export class PharmacyFeatureGuard implements CanActivate {
  constructor(private readonly planService: SubscriptionPlanService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user.userId;

    const plan = await this.getPlanForUser(userId);

    if (!plan.featurePharmacy) {
      throw new ForbiddenException({
        message: 'La pharmacie n\'est pas disponible sur votre plan',
        code: 'FEATURE_PHARMACY_NOT_AVAILABLE',
        upgrade: 'Passez au plan Starter ou supérieur',
      });
    }

    return true;
  }
}

// Utilisation
@Controller('pharmacy')
@UseGuards(PharmacyFeatureGuard)
export class PharmacyController {
  // ...
}
```

### Module Schedule
```typescript
// src/schedule/schedule.guard.ts
@Injectable()
export class ScheduleFeatureGuard implements CanActivate {
  constructor(private readonly planService: SubscriptionPlanService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const plan = await this.getPlanForUser(userId);

    if (!plan.featureSchedule) {
      throw new ForbiddenException({
        message: 'Le planning n\'est pas disponible sur votre plan',
        code: 'FEATURE_SCHEDULE_NOT_AVAILABLE',
        upgrade: 'Passez au plan Pro ou supérieur',
      });
    }

    return true;
  }
}
```

### Module Staff Messaging
```typescript
// src/staff/staff-messaging.guard.ts
@Injectable()
export class StaffMessagingGuard implements CanActivate {
  constructor(private readonly planService: SubscriptionPlanService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const plan = await this.getPlanForUser(userId);

    if (!plan.featureMessaging) {
      throw new ForbiddenException({
        message: 'La messagerie staff n\'est pas disponible sur votre plan',
        code: 'FEATURE_MESSAGING_NOT_AVAILABLE',
        upgrade: 'Passez au plan Essentiel ou supérieur',
      });
    }

    return true;
  }
}
```

---

## Helper pour récupérer le plan de l'utilisateur

```typescript
// src/subscription/subscription.utils.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription } from './subscription.entity';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionPlanService } from './services/subscription-plan.service';

@Injectable()
export class SubscriptionUtils {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    private readonly planService: SubscriptionPlanService,
  ) {}

  /**
   * Récupérer le plan actuel d'un utilisateur
   * Retourne le plan par défaut (Gratuit) si pas de souscription
   */
  async getPlanForUser(userId: number): Promise<SubscriptionPlan> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      return this.planService.getDefaultPlan();
    }

    // TODO: Adapter selon votre logique existante
    // Pour l'instant, on retourne le plan par défaut
    const plan = await this.planService.getPlanByName('gratuit');
    return plan || this.planService.getDefaultPlan();
  }
}

// Utilisation dans les services
@Injectable()
export class ConsultationService {
  constructor(
    private readonly subscriptionUtils: SubscriptionUtils,
  ) {}

  async createConsultation(userId: number, dto: CreateConsultationDto) {
    const plan = await this.subscriptionUtils.getPlanForUser(userId);
    // ... rest of the code
  }
}
```

---

## Checklist d'intégration

- [ ] Consultation module
  - [ ] Importer `QuotaUsageService`
  - [ ] Ajouter vérification `'consultations'` avant création
  - [ ] Incrémenter quota après création

- [ ] Hospitalization module
  - [ ] Importer `QuotaUsageService`
  - [ ] Ajouter vérification `'hospitalizations'` avant création
  - [ ] Incrémenter quota après création

- [ ] IA module
  - [ ] Importer `QuotaExtensionService` + `QuotaUsageService`
  - [ ] Ajouter vérification extensions en priorité
  - [ ] Fallback vers quota plan si pas d'extension
  - [ ] Incrémenter quota après IA call

- [ ] Staff module
  - [ ] Ajouter vérification `'staff'` avant création
  - [ ] Incrémenter quota après création
  - [ ] Ajouter guard pour messagerie

- [ ] Patient module
  - [ ] Ajouter vérification `'patients'` avant création
  - [ ] Incrémenter quota après création

- [ ] Feature guards
  - [ ] Pharmacy: `featurePharmacy`
  - [ ] Schedule: `featureSchedule`
  - [ ] Messaging: `featureMessaging`

- [ ] Tests
  - [ ] Vérifier que les quotas se bloquent
  - [ ] Vérifier que les extensions fonctionnent
  - [ ] Vérifier le reset mensuel
  - [ ] Vérifier les features désactivées

---

## Notes importantes

1. **Adapting the plan retrieval**: Vous devez adapter `getPlanForUser()` selon votre logique existante de récupération du plan de l'utilisateur.

2. **Error messages**: Les messages d'erreur utilisent le format standardisé du document spec.

3. **Feature gates**: Les features `false` doivent être complètement masquées de l'UI, pas seulement verrouillées.

4. **Extensions IA**: Elles prennent la priorité sur le quota plan.

5. **Logging**: Tous les appels doivent être loggés via `TrackingService`.

6. **Performance**: Les requêtes utilisent des indices de base de données pour la performance.
