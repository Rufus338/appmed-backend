import { Injectable, Logger, ForbiddenException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HospitalizationFollowUp } from './hospitalization-followup.entity';
import { Hospitalization } from './hospitalization.entity';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { SubscriptionLimitsService } from '../subscription/subscription-limits.service';
import { SubscriptionIaQuotaService } from '../subscription/subscription-ia-quota.service';
import { DeploymentService } from '../deployment/deployment.service';
import { AiGatewayClient } from '../deployment/ai/ai-gateway.client';
import { AiUsageModule } from '../deployment/entities/ai-usage-log.entity';
import {
  describeAiError,
  resolveAiProviderConfig,
  supportsOpenAiResponsesApi,
} from '../common/ai/ai-provider.config';
import {
  callChatCompletion,
  streamChatCompletion,
} from '../common/ai/openai-stream';

export interface AnalyseIAContext {
  hospitalizationData: {
    motif: string;
    dateAdmission: Date;
    dateSortie?: Date | undefined;
    diagnostic?: string | undefined;
    traitementInitial?: string | undefined;
    status: string;
    // v6.0: Consultation liée (origine de l'hospitalisation)
    consultationLiee?: {
      motif?: string;
      diagnosticPrincipal?: string;
      hypotheseDiagnostique?: string;
      signesVitaux?: any;
      antecedents?: string;
      date?: Date;
    } | undefined;
  };
  previousFollowups: Array<{
    date: Date | undefined;
    observations: string | undefined;
    traitementActuel?: string | undefined;
    signesVitaux?: any;
    analyseIA?: any;
    // v6.0: Structure SOAP complète
    soap?: any;
  }>;
  currentFollowup: {
    observations: string | undefined;
    traitementActuel?: string | undefined;
    signesVitaux?: any;
    // v6.0: Structure SOAP complète du suivi courant
    soap?: any;
  };
}

export interface AnalyseIA {
  synthese: string;
  evaluation: {
    gravite: 'FAIBLE' | 'MODEREE' | 'ELEVEE' | 'CRITIQUE';
    urgence: 'AUCUNE' | 'FAIBLE' | 'MODEREE' | 'ELEVEE';
    evolution: 'AMELIORATION' | 'STABLE' | 'DETERIORATION' | 'CRITIQUE';
    tendance?: string;
  };
  recommandations: string[];
  alertes: string[];
  examensRecommandes?: string[];
  surveillanceParticuliere?: string[];
  contexteHistorique?: string;
}

@Injectable()
export class FollowUpIAService {
  private readonly logger = new Logger(FollowUpIAService.name);

  constructor(
    @InjectRepository(HospitalizationFollowUp)
    private readonly followUpRepo: Repository<HospitalizationFollowUp>,
    @InjectRepository(Hospitalization)
    private readonly hospitalizationRepo: Repository<Hospitalization>,
    private readonly configService: ConfigService,
    private readonly subscriptionLimitsService: SubscriptionLimitsService,
    private readonly iaQuotaService: SubscriptionIaQuotaService,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly aiGatewayClient?: AiGatewayClient,
  ) {
    this.initializeIA();
  }

  /**
   * ✅ ON_PREMISE: les modèles IA restent côté MediQora ; l'installation utilise
   * un credential dédié via l'AI Gateway (aucune clé fournisseur locale).
   */
  private async isAiGatewayMode(): Promise<boolean> {
    if (!this.deploymentService || !this.aiGatewayClient) {
      return false;
    }
    if (!(await this.deploymentService.isOnPremise())) {
      return false;
    }
    return this.aiGatewayClient.isConfigured();
  }

  /**
   * Initialise la configuration IA - COMME LA CONSULTATION
   */
  private initializeIA(): void {
    const aiConfig = resolveAiProviderConfig(this.configService);

    if (!aiConfig.apiKey) {
      this.logger.warn(
        '⚠️ Clé API IA manquante (OPENAI_API_KEY / AI_API_KEY / DEEPSEEK_API_KEY / GROQ_API_KEY) - mode de secours activé',
      );
    } else {
      this.logger.log(
        `✅ IA configurée pour les suivis: provider=${aiConfig.provider}, modèle=${aiConfig.model}`,
      );
      this.logger.log(`  - baseURL: ${aiConfig.baseURL} (${aiConfig.source})`);
    }
  }

  /**
   * Appelle le fournisseur IA configuré - COMME LA CONSULTATION
   */
  private async appellerOpenAI(
    prompt: string,
    streamOptions?: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    },
  ): Promise<string> {
    const aiConfig = resolveAiProviderConfig(this.configService);
    const { apiKey, model, baseURL, provider } = aiConfig;
    const onDelta = streamOptions?.onDelta;
    const externalSignal = streamOptions?.signal;

    const useGateway = await this.isAiGatewayMode();
    if (!useGateway && !apiKey) {
      throw new Error('Clé API OpenAI manquante');
    }

    this.logger.log(
      `Appel API IA (${provider}/${model})${onDelta ? ' [streaming]' : ''}...`,
    );
    const startTime = Date.now();

    try {
      const client = useGateway
        ? null
        : new OpenAI({ apiKey: apiKey || 'missing-key', baseURL });

      // L'API `responses` n'existe que chez OpenAI : DeepSeek, Groq et les
      // proxys compatibles n'exposent que `chat/completions`.
      const useResponsesApi = supportsOpenAiResponsesApi(model, baseURL);
      const messages = [
        {
          role: 'system',
          content: `Tu es un médecin expert spécialisé dans l'analyse des suivis d'hospitalisation.
Tu dois fournir une analyse médicale détaillée et contextuelle en français, au format JSON strict.

Critères d'évaluation:
- GRAVITE: FAIBLE (état stable), MODEREE (surveillance nécessaire), ELEVEE (attention particulière), CRITIQUE (urgence médicale)
- URGENCE: AUCUNE (routine), FAIBLE (surveillance normale), MODEREE (surveillance renforcée), ELEVEE (intervention rapide nécessaire)
- EVOLUTION: AMELIORATION (progrès positifs), STABLE (sans changement notable), DETERIORATION (aggravation légère), CRITIQUE (aggravation sévère)

IMPORTANT: Utilise uniquement des caractères ASCII simples pour les listes. Utilise "- " au lieu de puces spéciales.

Réponds UNIQUEMENT au format JSON suivant:
{
  "synthese": "string - Résumé narratif du cas avec le contexte historique",
  "evaluation": {
    "gravite": "FAIBLE | MODEREE | ELEVEE | CRITIQUE",
    "urgence": "AUCUNE | FAIBLE | MODEREE | ELEVEE",
    "evolution": "AMELIORATION | STABLE | DETERIORATION | CRITIQUE",
    "tendance": "string - Description de la tendance observée"
  },
  "recommandations": ["array of string - Actions recommandées prioritaires (utilise '- ' pour les listes)"],
  "alertes": ["array of string - Alertes et points d'attention (utilise '- ' pour les listes)"],
  "examensRecommandes": ["array of string - Examens médicaux suggérés (utilise '- ' pour les listes)"],
  "surveillanceParticuliere": ["array of string - Points spécifiques à surveiller (utilise '- ' pour les listes)"],
  "contexteHistorique": "string - Résumé du contexte historique de l'hospitalisation"
}`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ];

      let reponse: string | undefined;

      if (useGateway) {
        const gatewayResult = await this.aiGatewayClient!.complete(
          {
            model,
            messages: messages as any,
            maxTokens: 3000,
            temperature: 0.3,
            metadata: { source: 'FollowUpIAService' },
          },
          { module: AiUsageModule.IA_FOLLOWUPS },
        );
        reponse = gatewayResult.content;
        if (onDelta && reponse) onDelta(reponse);
      } else if (useResponsesApi && !onDelta) {
        // Utiliser Responses API pour gpt-5* (OpenAI uniquement, sans streaming)
        const input = `SYSTEM:\n${messages[0]?.content || ''}\n\nUSER:\n${prompt}`;
        const responsesPromise = client!.responses.create({
          model,
          input,
        } as any);

        const resp: any = await Promise.race([
          responsesPromise,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout après 60s`)), 60000),
          ),
        ]);

        reponse = (resp &&
          (resp.output_text || resp.output?.[0]?.content?.[0]?.text)) as
          | string
          | undefined;
      } else {
        // Chat Completions : standard OpenAI + DeepSeek/Groq/proxy compatible.
        // Les modèles de raisonnement refusent `temperature` ; gpt-5* exige
        // `max_completion_tokens` au lieu de `max_tokens`.
        const isGpt5Model = /^gpt-5/i.test(model);
        const requestBody: any = isGpt5Model
          ? { model, max_completion_tokens: 3000 }
          : { model, max_tokens: 3000 };
        if (!isGpt5Model && !aiConfig.isReasoningModel) {
          requestBody.temperature = 0.3;
        }

        const result = onDelta
          ? await streamChatCompletion(
              client!,
              requestBody,
              messages,
              onDelta,
              externalSignal,
              120000,
            )
          : await callChatCompletion(
              client!,
              requestBody,
              messages,
              externalSignal,
              120000,
            );

        reponse = result.content;
      }

      if (externalSignal?.aborted) {
        const abortError = new Error('Génération interrompue');
        abortError.name = 'AbortError';
        throw abortError;
      }

      if (!reponse) {
        throw new Error("Réponse vide de l'API IA");
      }

      const responseTime = Date.now() - startTime;
      this.logger.log(
        `✅ Réponse IA reçue en ${responseTime}ms (${reponse.length} caractères)`,
      );

      return reponse;
    } catch (error) {
      if (
        externalSignal?.aborted ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        this.logger.log('Génération IA interrompue par le client');
        throw error;
      }
      this.logger.error(
        `❌ Erreur appel IA (${provider}/${model}): ${describeAiError(error)}`,
      );
      throw error;
    }
  }

  /**
   * Analyser un suivi existant en se basant sur son ID
   * @param followupId - ID du suivi à analyser
   * @param userId - ID de la structure (requis pour vérification quota)
   */
  async analyzeExistingFollowup(
    followupId: number,
    userId: number,
  ): Promise<AnalyseIA> {
    return this.runFollowupAnalysis(followupId, userId);
  }

  /**
   * Variante streaming : `onDelta` reçoit le texte brut (JSON) au fur et à
   * mesure. Le contrôleur en extrait la synthèse pour un affichage lisible.
   */
  async analyzeExistingFollowupStream(
    followupId: number,
    userId: number,
    onDelta: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<AnalyseIA> {
    return this.runFollowupAnalysis(followupId, userId, { onDelta, signal });
  }

  private async runFollowupAnalysis(
    followupId: number,
    userId: number,
    streamOptions: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    } = {},
  ): Promise<AnalyseIA> {
    this.logger.log(`🧠 Début de l'analyse IA pour le suivi ${followupId}`);

    // 1. Récupérer le suivi à analyser
    const followup = await this.followUpRepo.findOne({
      where: { id: followupId },
      relations: [
        'hospitalization',
        'hospitalization.patient',
        'hospitalization.originConsultation',
      ],
    });

    if (!followup) {
      this.logger.error(`❌ Suivi ${followupId} non trouvé`);
      throw new Error('Suivi non trouvé');
    }

    this.logger.log(`✅ Suivi ${followupId} récupéré`);
    const hospitalization = followup.hospitalization;

    if (!hospitalization) {
      this.logger.error(
        `❌ Hospitalisation non trouvée pour le suivi ${followupId}`,
      );
      throw new Error('Hospitalisation non trouvée');
    }

    // ✅ QUOTA IA SUIVI: incrémente + bloque si dépassé
    await this.iaQuotaService.incrementAndCheck(userId, 'followup');

    // 2. Récupérer tous les suivis précédents (avant celui-ci)
    const previousFollowups = await this.followUpRepo.find({
      where: { hospitalization: { id: hospitalization.id } },
      order: { dateTime: 'ASC' },
      relations: ['examens', 'ordonnances'],
    });

    // Filtrer pour ne garder que les suivis avant celui-ci
    const followupsBeforeCurrent = previousFollowups.filter(
      (f) =>
        f.id !== followupId &&
        f.dateTime &&
        followup.dateTime &&
        f.dateTime < followup.dateTime,
    );

    // 3. Construire le contexte complet (v6.0: SOAP + consultation liée)
    const originConsultation = hospitalization.originConsultation as any;
    const context: AnalyseIAContext = {
      hospitalizationData: {
        motif: hospitalization.admissionReason,
        dateAdmission: hospitalization.admissionDate,
        dateSortie: hospitalization.dischargeDate,
        diagnostic: hospitalization.medicalNotes,
        traitementInitial: hospitalization.treatmentPlan,
        status: hospitalization.status,
        consultationLiee: originConsultation
          ? {
              motif: originConsultation.motifEtPlaintes,
              diagnosticPrincipal: originConsultation.diagnosticPrincipal,
              hypotheseDiagnostique: originConsultation.hypotheseDiagnostique,
              signesVitaux: originConsultation.signesVitaux,
              antecedents: originConsultation.antecedents,
              date: originConsultation.dateTime || originConsultation.createdAt,
            }
          : undefined,
      },
      previousFollowups: followupsBeforeCurrent.map((f) => ({
        date: f.dateTime,
        observations: f.notes,
        traitementActuel: f.medicationAdministered || undefined,
        soap: f.soap,
        signesVitaux: {
          temperature: f.temperature?.toString(),
          tensionArterielle: f.bloodPressure,
          frequenceCardiaque: f.heartRate?.toString(),
          frequenceRespiratoire: f.respiratoryRate?.toString(),
          saturationO2: f.oxygenSaturation?.toString(),
          glycemie: f.glucoseLevel?.toString(),
          douleur: f.painLevel,
        },
        analyseIA: f.analyseIA,
      })),
      currentFollowup: {
        observations: followup.notes,
        traitementActuel: followup.medicationAdministered || undefined,
        soap: followup.soap,
        signesVitaux: {
          temperature: followup.temperature?.toString(),
          tensionArterielle: followup.bloodPressure,
          frequenceCardiaque: followup.heartRate?.toString(),
          frequenceRespiratoire: followup.respiratoryRate?.toString(),
          saturationO2: followup.oxygenSaturation?.toString(),
          glycemie: followup.glucoseLevel?.toString(),
          douleur: followup.painLevel,
        },
      },
    };

    // 4. Générer l'analyse IA contextuelle
    this.logger.log(`📊 Génération de l'analyse IA contextuelle...`);
    let analysis: AnalyseIA;

    try {
      analysis = await this.analyzeWithContext(
        context,
        hospitalization,
        streamOptions,
      );
      this.logger.log(`✅ Analyse IA générée avec succès`);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        this.logger.log(`Analyse du suivi ${followupId} interrompue`);
        throw error;
      }
      this.logger.error(
        `❌ Erreur lors de la génération de l'analyse IA:`,
        error,
      );
      throw error;
    }

    // 5. Sauvegarder l'analyse dans le suivi
    if (streamOptions.signal?.aborted) {
      const abortError = new Error('Génération interrompue');
      abortError.name = 'AbortError';
      throw abortError;
    }

    try {
      followup.analyseIA = analysis;
      await this.followUpRepo.save(followup);
      this.logger.log(`💾 Analyse IA sauvegardée pour le suivi ${followupId}`);
    } catch (error) {
      this.logger.error(`❌ Erreur lors de la sauvegarde de l'analyse:`, error);
      throw error;
    }

    return analysis;
  }

  /**
   * Générer une analyse contextuelle (sans ID de suivi, utilisé pour preview)
   */
  async generateContextualAnalysis(
    hospitalizationId: number,
    currentFollowupData: any,
    userId: number,
  ): Promise<AnalyseIA> {
    // 1. Récupérer les données de l'hospitalisation d'origine
    const hospitalization = await this.hospitalizationRepo.findOne({
      where: { id: hospitalizationId },
      relations: ['patient', 'originConsultation'],
    });

    if (!hospitalization) {
      throw new Error('Hospitalisation non trouvée');
    }

    // ✅ QUOTA IA SUIVI: incrémente + bloque si dépassé
    await this.iaQuotaService.incrementAndCheck(userId, 'followup');

    // 2. Récupérer tous les suivis précédents
    const previousFollowups = await this.followUpRepo.find({
      where: { hospitalization: { id: hospitalizationId } },
      order: { dateTime: 'ASC' },
      relations: ['examens', 'ordonnances'],
    });

    // 3. Construire le contexte complet (v6.0: SOAP + consultation liée)
    const originConsultation = hospitalization.originConsultation as any;
    const context: AnalyseIAContext = {
      hospitalizationData: {
        motif: hospitalization.admissionReason,
        dateAdmission: hospitalization.admissionDate,
        dateSortie: hospitalization.dischargeDate,
        diagnostic: hospitalization.medicalNotes,
        traitementInitial: hospitalization.treatmentPlan,
        status: hospitalization.status,
        consultationLiee: originConsultation
          ? {
              motif: originConsultation.motifEtPlaintes,
              diagnosticPrincipal: originConsultation.diagnosticPrincipal,
              hypotheseDiagnostique: originConsultation.hypotheseDiagnostique,
              signesVitaux: originConsultation.signesVitaux,
              antecedents: originConsultation.antecedents,
              date: originConsultation.dateTime || originConsultation.createdAt,
            }
          : undefined,
      },
      previousFollowups: previousFollowups.map((f) => ({
        date: f.dateTime,
        observations: f.notes,
        traitementActuel: f.medicationAdministered || undefined,
        soap: f.soap,
        signesVitaux: {
          temperature: f.temperature?.toString(),
          tensionArterielle: f.bloodPressure,
          frequenceCardiaque: f.heartRate?.toString(),
          frequenceRespiratoire: f.respiratoryRate?.toString(),
          saturationO2: f.oxygenSaturation?.toString(),
          glycemie: f.glucoseLevel?.toString(),
          douleur: f.painLevel,
        },
        analyseIA: f.analyseIA,
      })),
      currentFollowup: {
        observations: currentFollowupData.observations,
        traitementActuel: currentFollowupData.traitementActuel,
        soap: currentFollowupData.soap,
        signesVitaux: currentFollowupData.signesVitaux,
      },
    };

    // 4. Générer l'analyse IA contextuelle
    return this.analyzeWithContext(context, hospitalization);
  }

  private async analyzeWithContext(
    context: AnalyseIAContext,
    hospitalization: Hospitalization,
    streamOptions: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    } = {},
  ): Promise<AnalyseIA> {
    // Vérifier si un fournisseur IA est disponible
    const aiConfig = resolveAiProviderConfig(this.configService);
    if (!aiConfig.apiKey && !(await this.isAiGatewayMode())) {
      this.logger.warn(
        '⚠️ Aucun fournisseur IA disponible - utilisation du mode de secours',
      );
      return this.analyzeWithRules(context, hospitalization);
    }

    try {
      // Générer l'analyse avec le fournisseur configuré
      return await this.analyzeWithAI(
        context,
        hospitalization,
        streamOptions,
      );
    } catch (error) {
      if (
        streamOptions.signal?.aborted ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw error;
      }
      this.logger.error(
        `❌ Erreur génération IA, bascule sur mode règles:`,
        error,
      );
      return this.analyzeWithRules(context, hospitalization);
    }
  }

  private async analyzeWithAI(
    context: AnalyseIAContext,
    hospitalization: Hospitalization,
    streamOptions: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    } = {},
  ): Promise<AnalyseIA> {
    const userPrompt = this.buildAnalysisPrompt(context);

    try {
      // Appeler le fournisseur IA directement (comme la consultation)
      const reponseIA = await this.appellerOpenAI(userPrompt, streamOptions);

      this.logger.log(`📊 Parsing de la réponse JSON...`);

      // Parser la réponse JSON
      try {
        const result = JSON.parse(reponseIA) as AnalyseIA;
        this.logger.log(`✅ Réponse JSON parsée avec succès`);
        return result;
      } catch (parseError) {
        this.logger.warn(`⚠️ Erreur parsing JSON, fallback sur mode règles`);
        this.logger.debug(`Réponse brute: ${reponseIA.substring(0, 500)}`);
        throw parseError;
      }
    } catch (error) {
      this.logger.error(`❌ Erreur analyse IA:`, error);
      throw error;
    }
  }

  private buildAnalysisPrompt(context: AnalyseIAContext): string {
    const { hospitalizationData, previousFollowups, currentFollowup } = context;

    const daysSinceAdmission = Math.floor(
      (Date.now() - new Date(hospitalizationData.dateAdmission).getTime()) /
        (1000 * 60 * 60 * 24),
    );

    let prompt = `INFORMATIONS SUR L'HOSPITALISATION:
- Motif d'admission: ${hospitalizationData.motif}
- Date d'admission: ${new Date(hospitalizationData.dateAdmission).toLocaleDateString('fr-FR')} (il y a ${daysSinceAdmission} jours)
- Statut: ${hospitalizationData.status}`;

    if (hospitalizationData.diagnostic) {
      prompt += `\n- Diagnostic: ${hospitalizationData.diagnostic}`;
    }

    if (hospitalizationData.traitementInitial) {
      prompt += `\n- Traitement initial: ${hospitalizationData.traitementInitial}`;
    }

    // v6.0: Consultation liée (origine de l'hospitalisation)
    const consultationLiee = hospitalizationData.consultationLiee;
    if (consultationLiee) {
      prompt += `\n\nCONSULTATION LIÉE (origine de l'hospitalisation):`;
      if (consultationLiee.date) {
        prompt += `\n- Date: ${new Date(consultationLiee.date).toLocaleDateString('fr-FR')}`;
      }
      if (consultationLiee.motif) {
        prompt += `\n- Motif et plaintes: ${consultationLiee.motif}`;
      }
      if (consultationLiee.diagnosticPrincipal) {
        prompt += `\n- Diagnostic principal: ${consultationLiee.diagnosticPrincipal}`;
      }
      if (consultationLiee.hypotheseDiagnostique) {
        prompt += `\n- Hypothèse diagnostique: ${consultationLiee.hypotheseDiagnostique}`;
      }
      if (consultationLiee.signesVitaux) {
        prompt += `\n- Signes vitaux à la consultation: ${JSON.stringify(consultationLiee.signesVitaux)}`;
      }
      if (consultationLiee.antecedents) {
        prompt += `\n- Antécédents: ${consultationLiee.antecedents}`;
      }
    }

    prompt += `\n\nHISTORIQUE DES SUIVIS (${previousFollowups.length} suivis précédents):`;

    if (previousFollowups.length === 0) {
      prompt += `\nAucun suivi précédent - C'est le premier suivi de cette hospitalisation.`;
    } else {
      // Montrer les 3 derniers suivis en détail
      const recentFollowups = previousFollowups.slice(-3);
      recentFollowups.forEach((followup, index) => {
        const dateStr = followup.date
          ? new Date(followup.date).toLocaleDateString('fr-FR')
          : 'Date non spécifiée';
        prompt += `\n\nSuivi ${index + 1} (${dateStr}):`;
        prompt += `\n- Observations: ${followup.observations || 'Non renseigné'}`;

        // v6.0: SOAP du suivi précédent
        if (followup.soap) {
          const soap = followup.soap;
          const subj = soap.subjectif;
          const obj = soap.objectif;
          const app = soap.appreciation;
          const prog = soap.programme;
          if (subj?.plaintePrincipale)
            prompt += `\n- Plainte principale: ${subj.plaintePrincipale}`;
          if (subj?.motifActuel) prompt += `\n- Motif actuel: ${subj.motifActuel}`;
          if (subj?.symptomesRapportes)
            prompt += `\n- Symptômes rapportés: ${subj.symptomesRapportes}`;
          if (obj?.etatGeneral) prompt += `\n- État général: ${obj.etatGeneral}`;
          if (obj?.examenPhysique) {
            const ep = obj.examenPhysique;
            const zones = [
              ['Tête et cou', ep.teteEtCou],
              ['Thorax', ep.thorax],
              ['Abdomen', ep.abdomen],
              ['Membres supérieurs', ep.membresSuperieurs],
              ['Membres inférieurs', ep.membresInferieurs],
              ['Neurologique', ep.neurologique],
              ['Particularités', ep.particularites],
            ].filter(([, v]) => v);
            if (zones.length > 0) {
              prompt += `\n- Examen physique:`;
              zones.forEach(([label, val]) => {
                prompt += `\n  * ${label}: ${val}`;
              });
            }
          }
          if (app?.evolution) prompt += `\n- Évolution appréciée: ${app.evolution}`;
          if (app?.diagnostics?.length) {
            prompt += `\n- Diagnostics: ${app.diagnostics.map((d: any) => d.libelle).join(', ')}`;
          }
          if (app?.commentaireClinique)
            prompt += `\n- Commentaire clinique: ${app.commentaireClinique}`;
          if (prog?.actions?.length) {
            prompt += `\n- Programme: ${prog.actions.map((a: any) => `${a.type}${a.libelle ? ` (${a.libelle})` : ''}`).join(', ')}`;
          }
        }

        if (followup.traitementActuel) {
          prompt += `\n- Traitement: ${followup.traitementActuel}`;
        }

        if (followup.signesVitaux) {
          prompt += `\n- Signes vitaux:`;
          if (followup.signesVitaux.temperature)
            prompt += ` Température: ${followup.signesVitaux.temperature}°C,`;
          if (followup.signesVitaux.tensionArterielle)
            prompt += ` TA: ${followup.signesVitaux.tensionArterielle},`;
          if (followup.signesVitaux.frequenceCardiaque)
            prompt += ` FC: ${followup.signesVitaux.frequenceCardiaque} bpm,`;
          if (followup.signesVitaux.saturationO2)
            prompt += ` SpO2: ${followup.signesVitaux.saturationO2}%`;
        }

        if (followup.analyseIA?.evaluation) {
          const evaluation = followup.analyseIA.evaluation;
          prompt += `\n- Évaluation précédente: Gravité ${evaluation.gravite}, Évolution ${evaluation.evolution}`;
        }
      });

      // Résumé des suivis plus anciens
      if (previousFollowups.length > 3) {
        prompt += `\n\n... et ${previousFollowups.length - 3} autre(s) suivi(s) plus ancien(s)`;
      }
    }

    prompt += `\n\nSUIVI ACTUEL À ANALYSER:`;
    prompt += `\n- Observations: ${currentFollowup.observations}`;

    // v6.0: SOAP du suivi courant
    if (currentFollowup.soap) {
      const soap = currentFollowup.soap;
      const subj = soap.subjectif;
      const obj = soap.objectif;
      const app = soap.appreciation;
      const prog = soap.programme;
      prompt += `\n- SOAP actuel:`;
      if (subj?.resumeCas) prompt += `\n  * Résumé du cas: ${subj.resumeCas}`;
      if (subj?.plaintePrincipale)
        prompt += `\n  * Plainte principale: ${subj.plaintePrincipale}`;
      if (subj?.motifActuel) prompt += `\n  * Motif actuel: ${subj.motifActuel}`;
      if (subj?.symptomesRapportes)
        prompt += `\n  * Symptômes rapportés: ${subj.symptomesRapportes}`;
      if (obj?.etatGeneral) prompt += `\n  * État général: ${obj.etatGeneral}`;
      if (obj?.examenPhysique) {
        const ep = obj.examenPhysique;
        const zones = [
          ['Tête et cou', ep.teteEtCou],
          ['Thorax', ep.thorax],
          ['Abdomen', ep.abdomen],
          ['Membres supérieurs', ep.membresSuperieurs],
          ['Membres inférieurs', ep.membresInferieurs],
          ['Neurologique', ep.neurologique],
          ['Particularités', ep.particularites],
        ].filter(([, v]) => v);
        if (zones.length > 0) {
          prompt += `\n  * Examen physique:`;
          zones.forEach(([label, val]) => {
            prompt += `\n    - ${label}: ${val}`;
          });
        }
      }
      if (app?.evolution) prompt += `\n  * Évolution: ${app.evolution}`;
      if (app?.diagnostics?.length) {
        prompt += `\n  * Diagnostics: ${app.diagnostics.map((d: any) => d.libelle).join(', ')}`;
      }
      if (app?.commentaireClinique)
        prompt += `\n  * Commentaire clinique: ${app.commentaireClinique}`;
      if (prog?.actions?.length) {
        prompt += `\n  * Programme: ${prog.actions.map((a: any) => `${a.type}${a.libelle ? ` (${a.libelle})` : ''}`).join(', ')}`;
      }
    }

    if (currentFollowup.traitementActuel) {
      prompt += `\n- Traitement actuel: ${currentFollowup.traitementActuel}`;
    }

    if (currentFollowup.signesVitaux) {
      prompt += `\n- Signes vitaux actuels:`;
      const sv = currentFollowup.signesVitaux;
      if (sv.temperature) prompt += `\n  - Température: ${sv.temperature}°C`;
      if (sv.tensionArterielle)
        prompt += `\n  - Tension artérielle: ${sv.tensionArterielle}`;
      if (sv.frequenceCardiaque)
        prompt += `\n  - Fréquence cardiaque: ${sv.frequenceCardiaque} bpm`;
      if (sv.frequenceRespiratoire)
        prompt += `\n  - Fréquence respiratoire: ${sv.frequenceRespiratoire} /min`;
      if (sv.saturationO2) prompt += `\n  - Saturation O2: ${sv.saturationO2}%`;
      if (sv.glycemie) prompt += `\n  - Glycémie: ${sv.glycemie} g/L`;
      if (sv.douleur) prompt += `\n  - Niveau de douleur: ${sv.douleur}`;
    }

    prompt += `\n\nANALYSE DEMANDÉE:
Analyse l'état actuel du patient en tenant compte de son historique d'hospitalisation.
Compare les signes vitaux avec les suivis précédents pour identifier les tendances.
Fournis des recommandations contextuelles et identifie les alertes pertinentes.`;

    return prompt;
  }

  private analyzeWithRules(
    context: AnalyseIAContext,
    hospitalization: Hospitalization,
  ): AnalyseIA {
    const { hospitalizationData, previousFollowups, currentFollowup } = context;

    // Analyse de l'évolution temporelle
    const evolutionAnalysis = this.analyzeEvolution(
      previousFollowups,
      currentFollowup,
    );

    // Analyse des signes vitaux
    const signesVitauxAnalysis = this.analyzeSignesVitaux(
      currentFollowup.signesVitaux,
      previousFollowups,
    );

    // Génération du contexte historique
    const contexteHistorique = this.generateHistoricalContext(
      hospitalizationData,
      previousFollowups,
    );

    // Évaluation de la gravité et urgence
    const evaluation = this.evaluateState(
      currentFollowup,
      evolutionAnalysis,
      signesVitauxAnalysis,
      previousFollowups.length,
    );

    // Génération des recommandations contextuelles
    const recommandations = this.generateRecommendations(
      evaluation,
      currentFollowup,
      hospitalizationData,
      previousFollowups,
    );

    // Génération des alertes
    const alertes = this.generateAlerts(
      evaluation,
      signesVitauxAnalysis,
      evolutionAnalysis,
    );

    // Examens recommandés basés sur l'évolution
    const examensRecommandes = this.recommendExams(
      evaluation,
      hospitalizationData,
      currentFollowup,
    );

    // Points de surveillance particulière
    const surveillanceParticuliere = this.identifySurveillancePoints(
      evaluation,
      hospitalizationData,
      evolutionAnalysis,
    );

    // Synthèse globale
    const synthese = this.generateSynthesis(
      hospitalizationData,
      previousFollowups.length,
      evaluation,
      contexteHistorique,
    );

    return {
      synthese,
      evaluation,
      recommandations,
      alertes,
      examensRecommandes,
      surveillanceParticuliere,
      contexteHistorique,
    };
  }

  private analyzeEvolution(
    previousFollowups: any[],
    currentFollowup: any,
  ): { trend: string; concerns: string[] } {
    const concerns: string[] = [];
    let trend = 'stable';

    if (previousFollowups.length === 0) {
      return { trend: 'initial', concerns: [] };
    }

    // Analyser la progression des observations
    const recentFollowup = previousFollowups[previousFollowups.length - 1];

    // Mots-clés négatifs dans les observations
    const negativeKeywords = [
      'détérioration',
      'aggravation',
      'empire',
      'pire',
      'douleur intense',
      'fièvre élevée',
      'complications',
    ];

    const positiveKeywords = [
      'amélioration',
      'mieux',
      'stable',
      'réduite',
      'diminution',
      'progression positive',
    ];

    const currentObs = currentFollowup.observations?.toLowerCase() || '';

    // v6.0: Priorité à l'évolution SOAP (A — Appréciation) si renseignée
    const currentSoapEvolution = currentFollowup.soap?.appreciation?.evolution;
    if (currentSoapEvolution === 'DEFAVORABLE') {
      trend = 'deterioration';
      concerns.push('Évolution clinique défavorable (SOAP A)');
    } else if (currentSoapEvolution === 'FAVORABLE') {
      trend = 'amelioration';
    } else if (currentSoapEvolution === 'STATIONNAIRE') {
      trend = 'stable';
    }

    if (negativeKeywords.some((kw) => currentObs.includes(kw))) {
      trend = 'deterioration';
      concerns.push('Signes de détérioration détectés dans les observations');
    } else if (positiveKeywords.some((kw) => currentObs.includes(kw))) {
      trend = 'amelioration';
    }

    // Comparer le nombre de suivis (fréquence élevée = préoccupation)
    if (previousFollowups.length > 5) {
      const daysSinceAdmission = previousFollowups.length; // Approximation
      if (daysSinceAdmission > 7) {
        concerns.push(
          'Hospitalisation prolongée nécessitant une surveillance continue',
        );
      }
    }

    return { trend, concerns };
  }

  private analyzeSignesVitaux(
    currentSignes: any,
    previousFollowups: any[],
  ): { status: string; alerts: string[] } {
    const alerts: string[] = [];
    let status = 'normal';

    if (!currentSignes) {
      return { status: 'unknown', alerts: ['Signes vitaux non renseignés'] };
    }

    // Valeurs normales de référence
    const normalRanges = {
      temperature: { min: 36.5, max: 37.5 },
      tensionSystolique: { min: 90, max: 140 },
      tensionDiastolique: { min: 60, max: 90 },
      frequenceCardiaque: { min: 60, max: 100 },
      frequenceRespiratoire: { min: 12, max: 20 },
      saturationO2: { min: 95, max: 100 },
    };

    // Analyse de la température
    if (currentSignes.temperature) {
      const temp = parseFloat(currentSignes.temperature);
      if (temp > 38.5) {
        alerts.push(`Fièvre élevée détectée (${temp}°C)`);
        status = 'anormal';
      } else if (temp > 37.5) {
        alerts.push(`Température légèrement élevée (${temp}°C)`);
      } else if (temp < 36) {
        alerts.push(`Hypothermie détectée (${temp}°C)`);
        status = 'anormal';
      }
    }

    // Analyse de la tension artérielle
    if (currentSignes.tensionArterielle) {
      const [systolique, diastolique] = currentSignes.tensionArterielle
        .split('/')
        .map(parseFloat);

      if (systolique > 160 || diastolique > 100) {
        alerts.push('Hypertension sévère détectée');
        status = 'anormal';
      } else if (systolique < 90 || diastolique < 60) {
        alerts.push('Hypotension détectée');
        status = 'anormal';
      }
    }

    // Analyse de la fréquence cardiaque
    if (currentSignes.frequenceCardiaque) {
      const fc = parseInt(currentSignes.frequenceCardiaque);
      if (fc > 120) {
        alerts.push(`Tachycardie détectée (${fc} bpm)`);
        status = 'anormal';
      } else if (fc < 50) {
        alerts.push(`Bradycardie détectée (${fc} bpm)`);
        status = 'anormal';
      }
    }

    // Analyse de la saturation en oxygène
    if (currentSignes.saturationO2) {
      const sat = parseFloat(currentSignes.saturationO2);
      if (sat < 92) {
        alerts.push(`Saturation en oxygène faible (${sat}%)`);
        status = 'critique';
      } else if (sat < 95) {
        alerts.push(`Saturation en oxygène sous-optimale (${sat}%)`);
        status = 'anormal';
      }
    }

    // Comparer avec les suivis précédents
    if (previousFollowups.length > 0) {
      const recentFollowup = previousFollowups[previousFollowups.length - 1];
      if (
        recentFollowup.signesVitaux &&
        currentSignes.temperature &&
        recentFollowup.signesVitaux.temperature
      ) {
        const tempDiff =
          parseFloat(currentSignes.temperature) -
          parseFloat(recentFollowup.signesVitaux.temperature);
        if (Math.abs(tempDiff) > 1) {
          alerts.push(
            `Variation importante de température (${tempDiff > 0 ? '+' : ''}${tempDiff.toFixed(1)}°C)`,
          );
        }
      }
    }

    return { status, alerts };
  }

  private generateHistoricalContext(
    hospitalizationData: any,
    previousFollowups: any[],
  ): string {
    const admissionDate = new Date(hospitalizationData.dateAdmission);
    const daysSinceAdmission = Math.floor(
      (Date.now() - admissionDate.getTime()) / (1000 * 60 * 60 * 24),
    );

    let context = `Patient hospitalisé depuis ${daysSinceAdmission} jour(s) pour ${hospitalizationData.motif}.`;

    // v6.0: Consultation liée dans le contexte historique
    const consultationLiee = hospitalizationData.consultationLiee;
    if (consultationLiee) {
      if (consultationLiee.diagnosticPrincipal) {
        context += `\nDiagnostic posé à la consultation liée: ${consultationLiee.diagnosticPrincipal}.`;
      }
      if (consultationLiee.motif) {
        context += `\nMotif de consultation initiale: ${consultationLiee.motif}.`;
      }
      if (consultationLiee.antecedents) {
        context += `\nAntécédents: ${consultationLiee.antecedents}.`;
      }
    }

    if (hospitalizationData.diagnostic) {
      context += ` Diagnostic: ${hospitalizationData.diagnostic}.`;
    }

    context += ` Nombre de suivis précédents: ${previousFollowups.length}.`;

    // Analyser l'évolution générale (SOAP appreciation + analyseIA précédente)
    if (previousFollowups.length > 0) {
      const evolutionTypes = previousFollowups
        .map((f) => f.analyseIA?.evaluation?.evolution)
        .filter(Boolean);

      // v6.0: Ajouter l'évolution SOAP (A) des suivis précédents
      previousFollowups.forEach((f) => {
        const ev = f.soap?.appreciation?.evolution;
        if (ev === 'FAVORABLE') evolutionTypes.push('AMELIORATION');
        else if (ev === 'DEFAVORABLE') evolutionTypes.push('DETERIORATION');
      });

      const ameliorationCount = evolutionTypes.filter(
        (e) => e === 'AMELIORATION',
      ).length;
      const deteriorationCount = evolutionTypes.filter(
        (e) => e === 'DETERIORATION',
      ).length;

      if (ameliorationCount > deteriorationCount) {
        context += ' Tendance générale: amélioration progressive.';
      } else if (deteriorationCount > ameliorationCount) {
        context += ' Tendance générale: surveillance renforcée nécessaire.';
      } else {
        context += ' État stable avec surveillance continue.';
      }
    }

    return context;
  }

  private evaluateState(
    currentFollowup: any,
    evolutionAnalysis: any,
    signesVitauxAnalysis: any,
    followupCount: number,
  ): AnalyseIA['evaluation'] {
    let gravite: AnalyseIA['evaluation']['gravite'] = 'FAIBLE';
    let urgence: AnalyseIA['evaluation']['urgence'] = 'AUCUNE';
    let evolution: AnalyseIA['evaluation']['evolution'] = 'STABLE';

    // Évaluer la gravité basée sur les signes vitaux
    if (signesVitauxAnalysis.status === 'critique') {
      gravite = 'CRITIQUE';
      urgence = 'ELEVEE';
    } else if (signesVitauxAnalysis.status === 'anormal') {
      gravite = 'MODEREE';
      urgence = 'MODEREE';
    } else if (signesVitauxAnalysis.alerts.length > 2) {
      gravite = 'ELEVEE';
      urgence = 'MODEREE';
    }

    // Évaluer l'évolution
    if (evolutionAnalysis.trend === 'amelioration') {
      evolution = 'AMELIORATION';
      if (gravite === 'FAIBLE') {
        urgence = 'AUCUNE';
      }
    } else if (evolutionAnalysis.trend === 'deterioration') {
      evolution = 'DETERIORATION';
      gravite = gravite === 'FAIBLE' ? 'MODEREE' : 'ELEVEE';
      urgence = urgence === 'AUCUNE' ? 'MODEREE' : 'ELEVEE';
    }

    // Hospitalisation prolongée
    if (followupCount > 7) {
      if (evolution !== 'AMELIORATION') {
        gravite = gravite === 'FAIBLE' ? 'MODEREE' : gravite;
      }
    }

    const tendance = `${evolutionAnalysis.trend} - ${signesVitauxAnalysis.status}`;

    return { gravite, urgence, evolution, tendance };
  }

  private generateRecommendations(
    evaluation: AnalyseIA['evaluation'],
    currentFollowup: any,
    hospitalizationData: any,
    previousFollowups: any[],
  ): string[] {
    const recommandations: string[] = [];

    // Recommandations basées sur la gravité
    if (evaluation.gravite === 'CRITIQUE') {
      recommandations.push('Surveillance médicale immédiate requise');
      recommandations.push('Vérifier tous les signes vitaux toutes les heures');
      recommandations.push("Préparer une intervention d'urgence si nécessaire");
    } else if (evaluation.gravite === 'ELEVEE') {
      recommandations.push('Surveillance renforcée recommandée');
      recommandations.push('Vérifier les signes vitaux toutes les 2-4 heures');
    } else if (evaluation.gravite === 'MODEREE') {
      recommandations.push('Maintenir la surveillance régulière');
      recommandations.push('Vérifier les signes vitaux toutes les 6 heures');
    }

    // Recommandations basées sur l'évolution
    if (evaluation.evolution === 'AMELIORATION') {
      recommandations.push('Continuer le traitement actuel');
      if (previousFollowups.length > 3) {
        recommandations.push(
          "Envisager une planification de sortie si l'amélioration se maintient",
        );
      }
    } else if (evaluation.evolution === 'DETERIORATION') {
      recommandations.push('Réévaluer le plan de traitement');
      recommandations.push(
        'Consulter un spécialiste si la détérioration persiste',
      );
    }

    // Recommandations basées sur le traitement
    if (currentFollowup.traitementActuel) {
      recommandations.push("Évaluer l'efficacité du traitement actuel");
      recommandations.push('Surveiller les effets secondaires possibles');
    }

    // Recommandations générales
    recommandations.push('Maintenir une bonne hydratation');
    recommandations.push('Assurer le confort du patient');

    return recommandations;
  }

  private generateAlerts(
    evaluation: AnalyseIA['evaluation'],
    signesVitauxAnalysis: any,
    evolutionAnalysis: any,
  ): string[] {
    const alertes: string[] = [];

    // Alertes critiques
    if (evaluation.urgence === 'ELEVEE') {
      alertes.push('⚠️ ALERTE: Intervention médicale urgente requise');
    }

    // Alertes des signes vitaux
    alertes.push(...signesVitauxAnalysis.alerts);

    // Alertes d'évolution
    alertes.push(...evolutionAnalysis.concerns);

    // Alertes basées sur la gravité
    if (evaluation.gravite === 'CRITIQUE') {
      alertes.push('État critique - Surveillance continue obligatoire');
    }

    if (
      evaluation.evolution === 'DETERIORATION' &&
      evaluation.gravite !== 'FAIBLE'
    ) {
      alertes.push("Détérioration de l'état - Réévaluation urgente nécessaire");
    }

    return alertes.length > 0 ? alertes : ['Aucune alerte majeure'];
  }

  private recommendExams(
    evaluation: AnalyseIA['evaluation'],
    hospitalizationData: any,
    currentFollowup: any,
  ): string[] {
    const examens: string[] = [];

    // Examens selon la gravité
    if (evaluation.gravite === 'CRITIQUE' || evaluation.urgence === 'ELEVEE') {
      examens.push('Bilan sanguin complet en urgence');
      examens.push('Radiographie thoracique');
      examens.push('ECG');
    } else if (evaluation.gravite === 'ELEVEE') {
      examens.push('Bilan sanguin de contrôle');
      examens.push('Examens ciblés selon la pathologie');
    }

    // Examens selon les signes vitaux
    if (
      currentFollowup.signesVitaux?.saturationO2 &&
      parseFloat(currentFollowup.signesVitaux.saturationO2) < 95
    ) {
      examens.push('Gazométrie artérielle');
      examens.push('Radiographie thoracique si non récente');
    }

    if (
      currentFollowup.signesVitaux?.temperature &&
      parseFloat(currentFollowup.signesVitaux.temperature) > 38.5
    ) {
      examens.push('Hémocultures');
      examens.push('ECBU (Examen Cytobactériologique des Urines)');
    }

    // Examens de routine si évolution favorable
    if (
      evaluation.evolution === 'AMELIORATION' &&
      evaluation.gravite === 'FAIBLE'
    ) {
      examens.push('Bilan de contrôle standard');
    }

    return examens.length > 0 ? examens : ['Aucun examen urgent nécessaire'];
  }

  private identifySurveillancePoints(
    evaluation: AnalyseIA['evaluation'],
    hospitalizationData: any,
    evolutionAnalysis: any,
  ): string[] {
    const points: string[] = [];

    // Points de surveillance critiques
    if (evaluation.urgence === 'ELEVEE') {
      points.push('Signes vitaux en continu');
      points.push('État de conscience');
      points.push('Débit urinaire');
    }

    // Points de surveillance selon la gravité
    if (evaluation.gravite === 'ELEVEE' || evaluation.gravite === 'CRITIQUE') {
      points.push('Fonction respiratoire');
      points.push('Fonction cardiovasculaire');
      points.push('Température corporelle');
    }

    // Points de surveillance selon l'évolution
    if (evaluation.evolution === 'DETERIORATION') {
      points.push('Symptômes de détérioration');
      points.push('Réponse au traitement');
      points.push('Complications potentielles');
    }

    // Points généraux
    points.push('Douleur et confort du patient');
    points.push('Alimentation et hydratation');
    points.push('Mobilité et risque de thrombose');

    return points;
  }

  private generateSynthesis(
    hospitalizationData: any,
    followupCount: number,
    evaluation: AnalyseIA['evaluation'],
    contexteHistorique: string,
  ): string {
    let synthese = contexteHistorique;

    synthese += ` État actuel: gravité ${evaluation.gravite.toLowerCase()}, `;
    synthese += `évolution ${evaluation.evolution.toLowerCase()}, `;
    synthese += `urgence ${evaluation.urgence.toLowerCase()}.`;

    if (evaluation.evolution === 'AMELIORATION') {
      synthese += " Le patient montre des signes d'amélioration encourageants.";
    } else if (evaluation.evolution === 'DETERIORATION') {
      synthese +=
        ' Une attention particulière est requise en raison de la détérioration observée.';
    } else {
      synthese +=
        " L'état du patient reste stable et nécessite une surveillance continue.";
    }

    return synthese;
  }
}
