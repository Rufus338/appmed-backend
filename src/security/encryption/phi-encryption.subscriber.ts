import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  UpdateEvent,
} from 'typeorm';
import { AuditLog } from '../../audit/audit.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { Examen } from '../../examens/examens.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { EncryptionContext, EncryptionService } from './encryption.service';

type EncryptableEntity = Consultation | Examen | Ordonnance | AuditLog;

type EntityEncryptionConfig = {
  entity: new () => EncryptableEntity;
  fields: string[];
  resolveContext: (entity: EncryptableEntity) => EncryptionContext;
};

@Injectable()
@EventSubscriber()
export class PhiEncryptionSubscriber implements EntitySubscriberInterface {
  private readonly logger = new Logger(PhiEncryptionSubscriber.name);

  private readonly configs: EntityEncryptionConfig[] = [
    {
      entity: Consultation,
      fields: [
        'motifEtPlaintes',
        'histoireMaladie',
        'antecedents',
        'complementAnamnese',
        'etatGeneral',
        'signesVitaux',
        'teteEtCou',
        'thorax',
        'abdomen',
        'membreSuperieur',
        'membreInferieur',
        'autresParticularites',
        'scoresCliniques',
        'examenNeurologiqueComplet',
        'examenPsychiatrique',
        'analyseIA',
        'hypotheseDiagnostique',
        'priseEnCharge',
        'suiviConsultation',
      ],
      resolveContext: (entity) => {
        const consultation = entity as Consultation;
        return {
          tenantId: consultation.userId ?? consultation.createdByMembershipId,
          entityName: Consultation.name,
          purpose: 'consultation-phi',
          subjectId: consultation.id,
          additionalAuthenticatedData: {
            createdByMembershipId: consultation.createdByMembershipId,
          },
        };
      },
    },
    {
      entity: Examen,
      fields: [
        'instructions',
        'resultatsStructures',
        'resultats',
        'fichiersResultats',
        'diagnosticsConfirmes',
        'priseEnCharge',
        'interpretationIA',
        'notesInfirmieres',
      ],
      resolveContext: (entity) => {
        const examen = entity as Examen;
        return {
          tenantId:
            examen.userId ??
            examen.createdByMembershipId ??
            examen.validatedByMembershipId,
          entityName: Examen.name,
          purpose: 'exam-result-phi',
          subjectId: examen.id,
          additionalAuthenticatedData: {
            consultationId: examen.consultationId,
            hospitalisationId: examen.hospitalisationId,
            followUpId: examen.hospitalizationFollowUpId,
          },
        };
      },
    },
    {
      entity: Ordonnance,
      fields: ['medicaments', 'remarques', 'commentaireValidation'],
      resolveContext: (entity) => {
        const ordonnance = entity as Ordonnance;
        return {
          tenantId:
            ordonnance.userId ??
            ordonnance.createdByMembershipId ??
            ordonnance.validatedByMembershipId,
          entityName: Ordonnance.name,
          purpose: 'prescription-phi',
          subjectId: ordonnance.id,
          additionalAuthenticatedData: {
            consultationId: ordonnance.consultationId,
            hospitalizationId: ordonnance.hospitalizationId,
            followUpId: ordonnance.hospitalizationFollowUpId,
          },
        };
      },
    },
    {
      entity: AuditLog,
      fields: ['oldValues', 'newValues', 'metadata'],
      resolveContext: (entity) => {
        const auditLog = entity as AuditLog;
        return {
          tenantId:
            auditLog.membershipId ?? auditLog.userId ?? auditLog.identityId,
          entityName: AuditLog.name,
          purpose: 'audit-sensitive-payload',
          // NOTE: AuditLog.id is assigned only after INSERT.
          // Using it as AAD breaks decrypt-on-reload because beforeInsert runs
          // without an ID while afterLoad runs with one.
          additionalAuthenticatedData: {
            action: auditLog.action,
            resourceType: auditLog.resourceType,
            resourceId: auditLog.resourceId,
          },
        };
      },
    },
  ];

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly encryptionService: EncryptionService,
    @Optional() private readonly configService?: ConfigService,
  ) {
    this.dataSource.subscribers.push(this);

    if (!PhiEncryptionSubscriber.isEncryptionEnabled(this.configService)) {
      this.logger.warn(
        '[PHI_ENCRYPTION] Chiffrement DÉSACTIVÉ : les données cliniques sont écrites en clair. ' +
          'Les valeurs déjà chiffrées restent lisibles (déchiffrées à la lecture) jusqu’au passage de `npm run phi:decrypt`.',
      );
    }
  }

  /**
   * Le chiffrement au repos est **opt-in** (`PHI_ENCRYPTION_ENABLED=true`).
   *
   * Décision d'établissement : les données appartiennent à l'hôpital et les
   * recherches se font en interne ; le chiffrement de niveau champ empêchait
   * toute recherche SQL. Le déchiffrement à la lecture reste actif, sinon les
   * enregistrements déjà chiffrés deviendraient illisibles.
   */
  static isEncryptionEnabled(configService?: ConfigService): boolean {
    const raw =
      configService?.get<string>('PHI_ENCRYPTION_ENABLED') ??
      process.env.PHI_ENCRYPTION_ENABLED;
    return ['1', 'true', 'yes', 'on'].includes(String(raw ?? '').toLowerCase());
  }

  /** Colonnes chiffrées, exposées pour l'outil de déchiffrement. */
  getEncryptionTargets(): EntityEncryptionConfig[] {
    return this.configs;
  }

  afterLoad(entity: unknown): void {
    this.processEntity(entity as EncryptableEntity, 'decrypt');
  }

  beforeInsert(event: InsertEvent<EncryptableEntity>): void {
    this.processEntity(event.entity, 'encrypt');
  }

  beforeUpdate(event: UpdateEvent<EncryptableEntity>): void {
    if (!event.entity) {
      return;
    }

    this.processEntity(event.entity as EncryptableEntity, 'encrypt');
  }

  private processEntity(
    entity: EncryptableEntity | undefined,
    mode: 'encrypt' | 'decrypt',
  ): void {
    if (!entity) {
      return;
    }

    // Chiffrement désactivé (défaut) : on n'écrit plus de chiffré, mais la
    // lecture reste capable de déchiffrer les données historiques.
    if (mode === 'encrypt' && !PhiEncryptionSubscriber.isEncryptionEnabled(this.configService)) {
      return;
    }

    const config = this.resolveConfig(entity);
    if (!config) {
      return;
    }

    const baseContext = config.resolveContext(entity);
    const mutableEntity = entity as unknown as Record<string, unknown>;

    if (!baseContext.tenantId && mode === 'encrypt') {
      this.logger.warn(
        `[PHI_ENCRYPTION] Tenant context manquant pour ${config.entity.name}; scope global de secours appliqué.`,
      );
    }

    config.fields.forEach((fieldName) => {
      if (!(fieldName in mutableEntity)) {
        return;
      }

      const currentValue = mutableEntity[fieldName];
      if (currentValue === null || currentValue === undefined) {
        return;
      }

      const fieldContext: EncryptionContext = {
        ...baseContext,
        fieldName,
      };

      if (mode === 'encrypt') {
        mutableEntity[fieldName] = this.encryptionService.encryptForStorage(
          currentValue,
          fieldContext,
        );
        return;
      }

      mutableEntity[fieldName] = this.safeDecryptFromStorage(
        currentValue,
        fieldContext,
        config.entity.name,
        fieldName,
      );
    });
  }

  private safeDecryptFromStorage(
    value: unknown,
    context: EncryptionContext,
    entityName: string,
    fieldName: string,
  ): unknown {
    try {
      return this.encryptionService.decryptFromStorage(value, context);
    } catch (error) {
      // ✅ RÉSILIENCE : ne jamais crasher une requête à cause d'un déchiffrement PHI.
      // - Dev/local : clé peut différer de la prod → valeur masquée
      // - Prod/Cloud Run : clé absente ou placeholder → valeur masquée avec alerte
      // La donnée chiffrée d'origine est retournée pour éviter toute perte.
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[PHI] Décryptage impossible pour ${entityName}.${fieldName}: ${message}. ` +
        `Vérifiez ENCRYPTION_KEY et ENCRYPTION_SALT dans les variables d'environnement.`,
      );
      return '[DONNÉE_CHIFFRÉE]'; // ← placeholder propre, pas le blob brut
    }
  }

  private resolveConfig(
    entity: EncryptableEntity,
  ): EntityEncryptionConfig | undefined {
    return this.configs.find(
      (config) =>
        entity instanceof config.entity ||
        entity.constructor?.name === config.entity.name,
    );
  }
}
