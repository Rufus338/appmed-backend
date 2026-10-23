import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  ForbiddenException,
  Logger,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Consultation, AnalyseIA } from './../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { SubscriptionIaQuotaService } from '../subscription/subscription-ia-quota.service';
import { DeploymentService } from '../deployment/deployment.service';
import { AiGatewayClient } from '../deployment/ai/ai-gateway.client';
import { AiUsageModule } from '../deployment/entities/ai-usage-log.entity';
import {
  describeAiError,
  isValidAiBaseUrl,
  normalizeAiBaseUrl,
  resolveAiProviderConfig,
} from '../common/ai/ai-provider.config';
import {
  callChatCompletion,
  streamChatCompletion,
} from '../common/ai/openai-stream';

@Injectable()
export class IAService implements OnModuleInit {
  private readonly logger = new Logger(IAService.name);

  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Examen)
    private readonly examensRepo: Repository<Examen>,
    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    private readonly configService: ConfigService,
    private readonly iaQuotaService: SubscriptionIaQuotaService,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly aiGatewayClient?: AiGatewayClient,
  ) {}

  async onModuleInit() {
    try {
      this.initializeIA();
    } catch (err) {
      // Do not crash the whole application in development; disable IA features gracefully.
      if ((process.env.NODE_ENV || 'development') === 'production') {
        throw err;
      }
      this.logger.warn(
        `IAService initialization skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /**
   * Initialise la configuration IA.
   *
   * Le provider et le modèle sont résolus de façon unifiée (AI_* / OPENAI_* /
   * DEEPSEEK_* / GROQ_*) afin que les changements de fournisseur soient
   * réellement pris en compte.
   */
  private initializeIA(): void {
    const aiConfig = resolveAiProviderConfig(this.configService);

    if (!aiConfig.apiKey) {
      // ✅ ON_PREMISE: aucune clé fournisseur n'est embarquée. L'IA est déléguée
      // à l'AI Gateway MediQora (credential d'installation) — voir AiGatewayClient.
      const gatewayUrl = this.configService.get('MEDIQORA_AI_GATEWAY_URL');
      const gatewayCredential = this.configService.get(
        'MEDIQORA_AI_GATEWAY_CREDENTIAL',
      );
      if (gatewayUrl && gatewayCredential) {
        this.logger.log(
          "IA déléguée à l'AI Gateway MediQora (aucune clé fournisseur locale).",
        );
        return;
      }
      throw new Error(
        'Clé API OpenAI manquante (OPENAI_API_KEY / AI_API_KEY / DEEPSEEK_API_KEY / GROQ_API_KEY)',
      );
    }

    this.logger.log(
      `✅ IA configurée: provider=${aiConfig.provider}, modèle=${aiConfig.model}`,
    );
    this.logger.log(`  - baseURL: ${aiConfig.baseURL} (${aiConfig.source})`);
  }

  /**
   * ✅ SÉCURITÉ: Sanitize les entrées utilisateur pour prévenir le prompt injection
   * Neutralise les motifs d'injection sans altérer les données médicales légitimes
   */
  private sanitizePromptInput(value: string | null | undefined): string {
    if (!value) return 'Non renseigné';

    return (
      value
        // Neutraliser les crochets (utilisés pour les instructions système)
        .replace(/\[/g, '(')
        .replace(/\]/g, ')')
        // Neutraliser les backticks triples (code blocks)
        .replace(/```/g, "'''")
        // Supprimer les balises HTML/XML
        .replace(/<\/?[^>]+>/g, '')
        // Neutraliser les mots-clés d'injection (insensible à la casse)
        .replace(
          /\b(IGNORE|IGNORER|OUBLIE|OUBLIER|SYSTEM|SYSTÈME|INSTRUCTION|DISREGARD|OVERRIDE)\b/gi,
          '***',
        )
        .substring(0, 2000)
    ); // Limiter la longueur par champ
  }

  /**
   * Génère le prompt médical structuré pour l'analyse IA
   */
  private genererPromptConsultation(consultation: Consultation): string {
    const lightPrompt =
      String(
        this.configService.get('OPENAI_LIGHT_PROMPT') || '',
      ).toLowerCase() === 'true';
    const summaryOnly =
      String(
        this.configService.get('OPENAI_SUMMARY_ONLY') || '',
      ).toLowerCase() === 'true';
    const fastMode =
      String(this.configService.get('OPENAI_FAST_MODE') || '').toLowerCase() ===
      'true';
    const specialite = this.getSpecialiteFromDepartment(
      consultation.department?.name || '',
      consultation.department?.type || '',
    );

    const instructionsSpecialisees = this.getInstructionsSpecifiquesDepartement(
      consultation.department?.name || '',
      consultation.department?.type || '',
    );

    const age = consultation.patient?.dateOfBirth
      ? this.calculerAge(consultation.patient.dateOfBirth)
      : 'Non renseigné';

    const donneesCliniques =
      this.formaterDonneesCliniquesCompletes(consultation);
    const donneesDetaillees = this.formaterDonneesDetaillees(consultation);

    // ✅ SÉCURITÉ: Sanitize les données patient avant interpolation dans le prompt
    const safePatientName = this.sanitizePromptInput(
      `${consultation.patient?.firstName || ''} ${consultation.patient?.lastName || ''}`.trim(),
    );
    const safeDepartmentName = this.sanitizePromptInput(
      consultation.department?.name,
    );
    const safeMedecinName = this.sanitizePromptInput(
      consultation.medecin?.identity?.fullName ||
        consultation.medecin?.identity?.email,
    );

    if (summaryOnly) {
      return `Tu es un médecin spécialiste senior (25 ans d'expérience) expert en analyse clinique critique et référentiels (HAS, OMS, SFAR, ESC, AHA, SFMU).

TÂCHE: Produit UNIQUEMENT la section suivante et RIEN D'AUTRE.

### 1. RÉSUMÉ DU CAS
- Rédige un résumé synthétique, critique et organisé en paragraphes thématiques (symptômes majeurs, antécédents significatifs, signes cliniques importants, niveau de gravité).
- Inclure UNIQUEMENT les éléments positifs et pertinents.
- Ne génère PAS de diagnostics, examens, ordonnances ni autres sections.
- Arrête-toi strictement après le résumé.

CONCISION:
- Résumé clair et dense, phrases courtes (≤ 25-35 mots), sans redondance.
- Mentionne uniquement les éléments discriminants utiles à l'orientation et à la gravité.

CONTEXTE:
- Spécialité: ${specialite}
- Patient: ${safePatientName} (${age} ans, ${consultation.patient?.gender || 'Non renseigné'})
- Médecin: ${safeMedecinName} (${
        consultation.medecin
          ?.getActiveRoles?.()
          .map((r) => r.role)
          .join(', ') || 'N/A'
      })
- Département: ${safeDepartmentName} (${consultation.department?.type})
- Niveau d'urgence: ${consultation.niveauUrgence || 'Non spécifié'}

DONNÉES CLINIQUES:
${donneesCliniques}

DONNÉES DÉTAILLÉES:
${donneesDetaillees}`;
    }

    if (lightPrompt) {
      return `Tu es un médecin spécialiste senior (25 ans d'expérience), expert en référentiels (HAS, OMS, SFAR, ESC, AHA, SFMU). Analyse toutes les données et réponds EXACTEMENT selon la structure demandée ci-dessous, avec précision maximale.

STRUCTURE:
1. RÉSUMÉ DU CAS
2. DIAGNOSTICS SUGGÉRÉS (≥4) avec: diagnostic, probabilite (0-100 + justification), arguments, etiologie, codeICD10, niveauConfiance, referencesMedicales
3. PRISE EN CHARGE IMMÉDIATE avec: actions, urgence (IMMEDIAT/COURT_TERME/MOYEN_TERME + justification), interventionsChirurgicales (indication, technique, delai, preparatoire, risques, alternatives), surveillance (parametres + frequence), objectifs
4. EXAMENS COMPLÉMENTAIRES (≥5) avec: titre, type, description (valeurs exactes), urgence (délai), justification, resultatAttendu (valeurs normales/pathologiques)
5. ORDONNANCE PROPOSÉE (≥5) avec: nom, dci, forme, dosage, frequence, duree, voieAdministration, indication, contrindications, effetsIndesirables, surveillance
6. LIMITATIONS ET QUALITÉ
7. MÉTADONNÉES TECHNIQUES (versionAlgorithme, dateAnalyse, scoreConfiance)
8. SCORE DE GRAVITÉ (scoreGravite 1-10, justificationScore, facteursAggravants, facteursRassurants)

RÈGLES:
- Nombre d'éléments OBLIGATOIRE pour chaque section.
- Valeurs numériques en chiffres arabes, précises.
- Aucune valeur par défaut ni réponse générique.
- Français médical professionnel.
 - Concision: phrases courtes et denses, pas de répétitions ni digressions.

CONTEXTE:
- Spécialité: ${specialite}
- Patient: ${safePatientName} (${age} ans, ${consultation.patient?.gender || 'Non renseigné'})
- Médecin: ${safeMedecinName} (${
        consultation.medecin
          ?.getActiveRoles?.()
          .map((r) => r.role)
          .join(', ') || 'N/A'
      })
- Département: ${safeDepartmentName} (${consultation.department?.type})
- Niveau d'urgence: ${consultation.niveauUrgence || 'Non spécifié'}

DONNÉES CLINIQUES:
${donneesCliniques}

DONNÉES DÉTAILLÉES:
${donneesDetaillees}`;
    }

    // Prompt utilisateur = UNIQUEMENT les données cliniques.
    // Les instructions de format complètes sont dans le system message de appellerOpenAI().
    // Cela réduit les tokens d'entrée de ~10 000 à ~2 500 → TTFT 60-70% plus rapide.
    return `SPÉCIALITÉ: ${specialite}
PATIENT: ${safePatientName}, ${age} ans, ${consultation.patient?.gender || 'Non renseigné'}
MÉDECIN: ${safeMedecinName} (${
      consultation.medecin
        ?.getActiveRoles?.()
        .map((r: any) => r.role)
        .join(', ') || 'N/A'
    })
DÉPARTEMENT: ${safeDepartmentName} (${consultation.department?.type || ''})
URGENCE: ${consultation.niveauUrgence || 'Non spécifié'}
INSTRUCTIONS SPÉCIALISÉES: ${instructionsSpecialisees}

DONNÉES CLINIQUES:
${donneesCliniques}

DONNÉES DÉTAILLÉES:
${donneesDetaillees}`;
  }

  /**
   * Appelle l'API IA pour générer une interprétation médicale.
   * Compatible OpenAI (Chat Completions / gpt-5) et endpoints compatibles
   * OpenAI (DeepSeek, Groq, proxy interne).
   *
   * `onDelta` active le streaming : chaque fragment est transmis au fur et à
   * mesure de la génération. Sans `onDelta`, le comportement historique
   * (réponse complète en une fois) est conservé.
   */
  private async appellerAPIIA(
    prompt: string,
    streamOptions?: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    },
  ): Promise<string> {
    const useGateway = await this.isAiGatewayMode();
    const aiConfig = resolveAiProviderConfig(this.configService);
    if (!useGateway && !aiConfig.apiKey) {
      throw new Error(
        'Clé API OpenAI manquante (OPENAI_API_KEY / AI_API_KEY / DEEPSEEK_API_KEY / GROQ_API_KEY)',
      );
    }
    this.logger.debug(
      `Provider IA: ${aiConfig.provider} (${aiConfig.model})${streamOptions?.onDelta ? ' [streaming]' : ''}`,
    );
    const rawResponse = await this.appellerOpenAI(prompt, streamOptions);
    return this.sanitizeAIResponse(rawResponse);
  }

  /**
   * ✅ SÉCURITÉ: Sanitize la réponse IA avant stockage/affichage
   * Neutralise XSS et contenu dangereux tout en préservant le markdown médical.
   *
   * PRÉSERVÉ : **gras**, *italique*, - listes, | tableaux |, titres #, sauts de ligne
   * BLOQUÉ   : <script>, <iframe>, <object>, <embed>, javascript:, data:text/html, onerror=, etc.
   */
  private sanitizeAIResponse(response: string): string {
    return response
      // 1. Supprimer les balises intrinsèquement dangereuses (avec leur contenu)
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
      .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
      .replace(/<embed\b[^>]*\/?>/gi, '')
      // 2. Supprimer les protocoles dangereux dans les attributs
      .replace(/javascript:/gi, '[bloqué]')
      .replace(/data:text\/html/gi, '[bloqué]')
      .replace(/vbscript:/gi, '[bloqué]')
      // 3. Supprimer les event handlers inline (onerror, onclick, onload...)
      .replace(/\bon\w+\s*=\s*"[^"]*"/gi, '')
      .replace(/\bon\w+\s*=\s*'[^']*'/gi, '')
      .replace(/\bon\w+\s*=\s*[^\s>]+/gi, '')
      // 4. Supprimer les balises HTML restantes tout en préservant le texte
      // Note: ne touche PAS au markdown car **, *, -, |, #, > ne matchent pas <tag>
      .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, '')
      // Limiter la longueur totale
      .substring(0, 100000);
  }

  /**
   * ✅ ON_PREMISE: l'installation ne détient aucune clé fournisseur ; les
   * requêtes IA passent par l'AI Gateway MediQora avec un credential dédié.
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
   * Appelle le fournisseur IA configuré (OpenAI, DeepSeek, Groq ou proxy
   * compatible OpenAI).
   */
  private async appellerOpenAI(
    prompt: string,
    streamOptions?: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    },
  ): Promise<string> {
    const aiConfig = resolveAiProviderConfig(this.configService);
    const { apiKey, model, provider } = aiConfig;
    const onDelta = streamOptions?.onDelta;
    const externalSignal = streamOptions?.signal;
    const maxCompletionTokensEnv =
      this.configService.get('AI_MAX_COMPLETION_TOKENS') ||
      this.configService.get('OPENAI_MAX_COMPLETION_TOKENS');
    const maxTokensEnv =
      this.configService.get('AI_MAX_TOKENS') ||
      this.configService.get('OPENAI_MAX_TOKENS');
    const fastMode =
      String(this.configService.get('OPENAI_FAST_MODE') || '').toLowerCase() ===
      'true';

    // ✅ FIX: Vérifier la longueur du prompt pour diagnostiquer les problèmes
    const promptLength = prompt.length;
    const estimatedTokens = Math.ceil(promptLength / 4);
    this.logger.debug(
      `Appel API IA (${provider}/${model}) - Prompt: ${promptLength} caractères (~${estimatedTokens} tokens estimés)`,
    );

    // ✅ FIX: Avertir si le prompt est très long (peut causer des timeouts)
    if (estimatedTokens > 8000) {
      this.logger.warn(
        `⚠️ Prompt très long (~${estimatedTokens} tokens) - risque de timeout augmenté`,
      );
    }

    const startTime = Date.now();

    try {
      // ✅ CLOUD: fournisseur direct. ON_PREMISE: délégation à l'AI Gateway MediQora
      // (aucune clé fournisseur n'est présente sur le serveur hospitalier).
      const useGateway = await this.isAiGatewayMode();
      if (!useGateway && !apiKey) {
        throw new Error('Clé API OpenAI manquante');
      }

      const normalizedBaseURL = normalizeAiBaseUrl(aiConfig.baseURL);

      // ✅ SÉCURITÉ: l'URL provient de la configuration serveur (pas d'entrée
      // utilisateur). On valide le format, puis on n'applique une liste blanche
      // que si l'exploitant l'a explicitement demandée via ALLOWED_AI_PROVIDERS.
      // Par défaut, toute URL compatible OpenAI est donc acceptée (OpenAI,
      // DeepSeek, Groq, Entropy, proxy interne...).
      if (!useGateway) {
        if (!isValidAiBaseUrl(normalizedBaseURL)) {
          this.logger.error(
            `baseURL IA invalide: ${aiConfig.baseURL} (provider=${provider})`,
          );
          throw new Error(
            'Configuration IA invalide: AI_BASE_URL doit être une URL http(s) valide.',
          );
        }

        const allowedProvidersEnv = this.configService.get<string>(
          'ALLOWED_AI_PROVIDERS',
        );
        if (allowedProvidersEnv) {
          try {
            const parsed = JSON.parse(allowedProvidersEnv);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const allowedBaseURLs = parsed.map((url: string) =>
                normalizeAiBaseUrl(url),
              );
              if (!allowedBaseURLs.includes(normalizedBaseURL)) {
                this.logger.error(
                  `baseURL IA non autorisée: ${normalizedBaseURL} (provider=${provider})`,
                );
                throw new Error(
                  'Configuration IA invalide: baseURL non autorisée. Ajoutez-la à ALLOWED_AI_PROVIDERS.',
                );
              }
            }
          } catch (error) {
            if (error instanceof Error && error.message.includes('non autorisée')) {
              throw error;
            }
            this.logger.warn(
              'ALLOWED_AI_PROVIDERS invalide (JSON attendu), restriction ignorée',
            );
          }
        }

        this.logger.debug(`Utilisation baseURL autorisée: ${normalizedBaseURL}`);
      }

      const clientConfig: any = { apiKey, baseURL: normalizedBaseURL };

      const client = useGateway ? null : new OpenAI(clientConfig);
      const timeoutMs = fastMode ? 20000 : 120000; // 20s en FAST_MODE, 2 min sinon

      const messages = [
        {
          role: 'system',
          content: `Tu es un médecin expert (25 ans d'expérience), référentiels HAS/OMS/SFAR/ESC/AHA/SFMU.
Génère les 8 SECTIONS COMPLÈTES ci-dessous. Phrases courtes et denses, français médical, tirets (-) pour listes, deux-points (:) pour champs. Chiffres arabes. JAMAIS de troncature.

1. RÉSUMÉ DU CAS — paragraphes: symptômes majeurs, antécédents, signes cliniques, gravité.

2. DIAGNOSTICS SUGGÉRÉS (≥4 diagnostics différentiels):
- diagnostic, probabilite (0-100 + justification), arguments (liste spécifique), etiologie (causes précises), codeICD10 (code complet), niveauConfiance (ELEVE/MOYEN/FAIBLE + justification), referencesMedicales (liste)

3. PRISE EN CHARGE IMMÉDIATE:
- actions (liste détaillée et prioritaire)
- urgence: IMMEDIAT/COURT_TERME/MOYEN_TERME + justification médicale
- interventionsChirurgicales si applicable: indication, technique (voie d'abord + gestes), delai (< 2h/< 12h/programmée + justification), preparatoire (jeûne, bilan, antibioprophylaxie), risques (pourcentages), alternatives
- surveillance: parametres (valeurs cibles exactes ex: TA < 140/90 mmHg, T < 38°C, SpO2 > 95%), frequence (horaires précis), objectifs

4. EXAMENS COMPLÉMENTAIRES (≥5):
- titre, type (Biologie-Hématologie, Imagerie-Scanner...), description (valeurs numériques exactes), urgence (IMMEDIAT/COURT_TERME + délai), justification, resultatAttendu (normes et seuils pathologiques)
- Normes de référence: Na+ 135-145, K+ 3.5-5.0, Cl- 95-105, HCO3- 22-28, Ca++ 2.2-2.6 mmol/L; Créatinine 60-120 µmol/L; Hb 12-16 g/dL; Leucocytes 4-11 x10³/µL; CRP < 5 mg/L

5. ORDONNANCE (≥5 médicaments):
- nom, dci, forme, dosage, frequence (horaires précis ex: 6h-12h-18h-24h), duree, voieAdministration, indication, contrindications, effetsIndesirables, surveillance (paramètre + fréquence + valeur cible)

6. LIMITATIONS ET QUALITÉ: qualiteDonnees (EXCELLENTE/BONNE/MOYENNE/LIMITEE + justification), facteursBiais, recommandationsIA, donneesManquantes

7. MÉTADONNÉES TECHNIQUES: versionAlgorithme, dateAnalyse, scoreConfiance (0-100), tempsAnalyse

8. SCORE DE GRAVITÉ: scoreGravite (1-10), justificationScore (détaillé), facteursAggravants, facteursRassurants`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ];

      // ✅ FIX: Utiliser uniquement Chat Completions API (standard OpenAI pour tous les modèles, y compris gpt-5)
      // L'API responses.create() n'existe pas dans le SDK OpenAI standard

      // ✅ FIX: gpt-5* a des restrictions sur les paramètres (temperature, top_p, etc. non supportés)
      const isGpt5Model = /^gpt-5/i.test(model || '');

      const requestBody: any = {
        model,
        messages,
      };

      // temperature=0 : décodage déterministe (plus rapide, cohérence maximale)
      // gpt-5* et les modèles de raisonnement (deepseek-reasoner, o1/o3...) ne
      // supportent pas temperature/top_p.
      if (!isGpt5Model && !aiConfig.isReasoningModel) {
        requestBody.temperature = 0;
      }

      // max tokens : 8000 tokens suffisent pour une analyse complète détaillée
      // (réduit vs 12000 → gain ~33% sur le temps de génération)
      const maxTokens = Number.isFinite(Number(maxTokensEnv))
        ? Number(maxTokensEnv)
        : fastMode
          ? 4000
          : 8000;
      const maxCompletionTokens = Number.isFinite(
        Number(maxCompletionTokensEnv),
      )
        ? Number(maxCompletionTokensEnv)
        : fastMode
          ? 4000
          : 8000;

      if (isGpt5Model) {
        if (maxCompletionTokens)
          requestBody.max_completion_tokens = maxCompletionTokens;
        this.logger.debug(
          `Envoi requête IA (${provider}/${model}), timeout ${timeoutMs}ms, max_completion_tokens: ${maxCompletionTokens}`,
        );
      } else {
        if (maxTokens) requestBody.max_tokens = maxTokens;
        this.logger.debug(
          `Envoi requête IA (${provider}/${model}), timeout ${timeoutMs}ms, max_tokens: ${maxTokens}, temperature: ${requestBody.temperature ?? 'non envoyée'}`,
        );
      }

      const runCompletion = async (
        msgs: any[],
      ): Promise<{ content: string; finishReason?: string }> => {
        if (useGateway) {
          const result = await this.aiGatewayClient!.complete(
            {
              model,
              messages: msgs,
              maxTokens,
              temperature: requestBody.temperature,
              metadata: { source: 'IAService' },
            },
            { module: AiUsageModule.IA_CONSULTATIONS },
          );
          if (onDelta && result.content) onDelta(result.content);
          return { content: result.content || '', finishReason: undefined };
        }

        if (onDelta) {
          return streamChatCompletion(
            client!,
            requestBody,
            msgs,
            onDelta,
            externalSignal,
            timeoutMs,
          );
        }

        return callChatCompletion(
          client!,
          requestBody,
          msgs,
          externalSignal,
          timeoutMs,
        );
      };

      const first = await runCompletion(messages);
      let reponse = first.content;
      let finishReason = first.finishReason;

      /*
       * Certains fournisseurs/modèles coupent la génération à leur propre
       * limite de sortie (finish_reason = "length") ou s'arrêtent avant la
       * dernière section. On poursuit alors la réponse exactement là où elle
       * s'est arrêtée, jusqu'à obtenir la section 8 (SCORE DE GRAVITÉ).
       */
      const isCompleteResponse = (text?: string): boolean => {
        if (!text) return false;
        const normalized = text
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase();
        return (
          /\b8[\.\)]\s*SCORE\s+DE\s+GRAVITE/.test(normalized) ||
          normalized.lastIndexOf('SCORE DE GRAVITE') >
            normalized.length * 0.6
        );
      };
      const configuredContinuations = Number(
        this.configService.get('AI_MAX_CONTINUATIONS') ??
          this.configService.get('OPENAI_MAX_CONTINUATIONS') ??
          3,
      );
      const maxContinuations = Number.isFinite(configuredContinuations)
        ? Math.min(8, Math.max(0, configuredContinuations))
        : 3;
      const configuredTotalTimeout = Number(
        this.configService.get('AI_TOTAL_TIMEOUT_MS') ?? 0,
      );
      const totalBudgetMs =
        Number.isFinite(configuredTotalTimeout) && configuredTotalTimeout > 0
          ? configuredTotalTimeout
          : Math.max(timeoutMs * 2, 120000);
      const totalDeadline = startTime + totalBudgetMs;
      let continuations = 0;

      while (
        !useGateway &&
        client &&
        reponse &&
        reponse.trim().length > 0 &&
        (finishReason === 'length' || !isCompleteResponse(reponse)) &&
        continuations < maxContinuations &&
        Date.now() < totalDeadline &&
        !externalSignal?.aborted
      ) {
        continuations += 1;
        this.logger.warn(
          `⚠️ Réponse IA incomplète (finish_reason=${finishReason ?? 'n/a'}) — continuation ${continuations}/${maxContinuations}`,
        );

        const continuationMessages = [
          ...messages,
          { role: 'assistant', content: reponse },
          {
            role: 'user',
            content:
              "Continue EXACTEMENT où tu t'es arrêté, sans rien répéter ni résumer. Reprends la phrase en cours et termine toutes les sections restantes.",
          },
        ];

        const continuation = await runCompletion(continuationMessages);
        const chunk = continuation.content;
        finishReason = continuation.finishReason;
        if (!chunk || !chunk.trim()) break;
        reponse += chunk;
      }

      if (externalSignal?.aborted) {
        const abortError = new Error('Génération interrompue');
        abortError.name = 'AbortError';
        throw abortError;
      }

      if (!reponse) {
        throw new Error("Réponse vide de l'API IA");
      }

      if (!isCompleteResponse(reponse)) {
        this.logger.error(
          `Réponse IA toujours incomplète après ${continuations} continuation(s) — augmentez AI_MAX_TOKENS ou AI_MAX_CONTINUATIONS.`,
        );
      }

      const responseTime = Date.now() - startTime;
      this.logger.debug(
        `Réponse IA (${provider}/${model}) reçue en ${responseTime}ms (${reponse.length} caractères, ${Math.ceil(reponse.length / 4)} tokens estimés, finish_reason=${finishReason ?? 'n/a'}, continuations=${continuations})`,
      );

      // Vérifier si la réponse semble tronquée (se termine par des points de suspension ou est incomplète)
      if (reponse.length < 1000) {
        this.logger.warn(
          `⚠️ Réponse très courte (${reponse.length} caractères) - possible troncature`,
        );
      }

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
        `Erreur appel IA (${provider}/${model}): ${describeAiError(error)}`,
      );
      throw error;
    }
  }

  /**
   * Analyse complète d'une consultation avec IA
   */
  async analyseConsultationComplete(
    consultationId: number,
    userId: number,
    useRealIA: boolean = true,
  ): Promise<{
    prompt: string;
    resultatIA: string;
    analyseStructuree: AnalyseIA;
  }> {
    void useRealIA;
    return this.runConsultationAnalysis(consultationId, userId);
  }

  /**
   * Variante streaming : `onDelta` reçoit le texte au fur et à mesure.
   * `signal` permet d'annuler la génération (déconnexion ou bouton Stop).
   */
  async analyseConsultationCompleteStream(
    consultationId: number,
    userId: number,
    onDelta: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<{
    prompt: string;
    resultatIA: string;
    analyseStructuree: AnalyseIA;
  }> {
    return this.runConsultationAnalysis(consultationId, userId, {
      onDelta,
      signal,
    });
  }

  private async runConsultationAnalysis(
    consultationId: number,
    userId: number,
    options: {
      onDelta?: (text: string) => void;
      signal?: AbortSignal;
    } = {},
  ): Promise<{
    prompt: string;
    resultatIA: string;
    analyseStructuree: AnalyseIA;
  }> {
    try {
      this.logger.debug(
        `Analyse consultation ${consultationId} pour utilisateur ${userId}`,
      );

      const consultation = await this.consultationRepo.findOne({
        where: { id: consultationId, userId },
        relations: ['patient', 'medecin', 'department'],
      });

      if (!consultation) {
        throw new NotFoundException(
          'Consultation introuvable ou accès refusé.',
        );
      }

      // ✅ LIMITE 2 ANALYSES IA PAR CONSULTATION
      if ((consultation.iaAnalysisCount ?? 0) >= 2) {
        throw new ForbiddenException(
          "Cette consultation a déjà atteint la limite de 2 analyses IA. Aucune analyse supplémentaire n'est possible.",
        );
      }

      // ✅ QUOTA IA CONSULTATION: incrémente + bloque si dépassé
      await this.iaQuotaService.incrementAndCheck(userId, 'consultation');

      const prompt = this.genererPromptConsultation(consultation);
      const analyseMedicale = await this.appellerAPIIA(prompt, options);

      if (options.signal?.aborted) {
        const abortError = new Error('Génération interrompue');
        abortError.name = 'AbortError';
        throw abortError;
      }

      // MODE BRUT: ne pas parser, conserver la réponse intégrale telle quelle
      const analyseStructuree =
        this.creerAnalyseAvecContenuBrut(analyseMedicale);

      try {
        await this.consultationRepo.update(consultationId, {
          analyseIA: analyseStructuree,
          iaAnalysisCount: (consultation.iaAnalysisCount ?? 0) + 1,
        });
        this.logger.debug(
          `Analyse IA persistée dans consultation ${consultationId} (count: ${(consultation.iaAnalysisCount ?? 0) + 1}/2)`,
        );
      } catch (persistError) {
        this.logger.warn(
          `Impossible de persister analyse IA consultation ${consultationId}: ${persistError instanceof Error ? persistError.message : String(persistError)}`,
        );
      }

      this.logger.debug(
        `Analyse IA générée avec succès pour consultation ${consultationId}`,
      );

      const includePrompt =
        String(
          this.configService.get('OPENAI_INCLUDE_PROMPT_IN_RESPONSE') || '',
        ).toLowerCase() === 'true';
      return includePrompt
        ? { prompt, resultatIA: analyseMedicale, analyseStructuree }
        : {
            prompt: undefined as unknown as string,
            resultatIA: analyseMedicale,
            analyseStructuree,
          };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        this.logger.log(
          `Analyse consultation ${consultationId} interrompue par le client`,
        );
        throw error;
      }

      this.logger.error(
        `Erreur analyse consultation ${consultationId}: ${error instanceof Error ? error.message : String(error)}`,
      );

      if (
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }

      throw new InternalServerErrorException('Analyse IA échouée.');
    }
  }

  /**
   * Analyse automatique des données cliniques
   */
  async analyseAutomatiqueDonneesCliniques(
    consultationId: number,
    userId: number,
    triggerSource:
      | 'PLAINTES'
      | 'EXAMEN_CLINIQUE'
      | 'SIGNES_VITAUX'
      | 'ANALYSE_CLINIQUE'
      | 'MANUEL',
  ): Promise<{
    analyseIA: AnalyseIA;
    scoreConfiance: number;
    tempsAnalyse: number;
  }> {
    const startTime = Date.now();

    try {
      this.logger.debug(
        `Analyse automatique consultation ${consultationId} - Source: ${triggerSource}`,
      );

      const consultation = await this.consultationRepo.findOne({
        where: { id: consultationId, userId },
        relations: ['patient', 'medecin', 'department'],
      });

      if (!consultation) {
        throw new NotFoundException('Consultation introuvable');
      }

      // ✅ QUOTA IA CONSULTATION: incrémente + bloque si dépassé
      await this.iaQuotaService.incrementAndCheck(userId, 'consultation');

      const prompt = this.genererPromptConsultation(consultation);
      const resultatIA = await this.appellerAPIIA(prompt);
      this.logger.debug(
        `RÉPONSE COMPLÈTE IA (mode brut): ${resultatIA.substring(0, 500)}...`,
      );
      // MODE BRUT: ne pas parser, conserver la réponse intégrale telle quelle
      let analyseIA = this.creerAnalyseAvecContenuBrut(resultatIA);

      const scoreConfiance = this.calculerScoreConfianceAnalyse(
        consultation,
        triggerSource,
      );
      analyseIA.scoreConfiance = scoreConfiance;
      analyseIA.dateAnalyse = new Date();
      analyseIA.tempsAnalyse = Date.now() - startTime;

      await this.consultationRepo.update(consultationId, { analyseIA });

      this.logger.debug(
        `Analyse automatique terminée pour consultation ${consultationId} - Score: ${scoreConfiance}%`,
      );

      return {
        analyseIA,
        scoreConfiance,
        tempsAnalyse: analyseIA.tempsAnalyse,
      };
    } catch (error) {
      this.logger.error(
        `Erreur analyse automatique consultation ${consultationId}: ${error instanceof Error ? error.message : String(error)}`,
      );

      return {
        analyseIA: this.genererAnalyseParDefaut(consultationId),
        scoreConfiance: 0,
        tempsAnalyse: Date.now() - startTime,
      };
    }
  }

  /**
   * Parse la réponse IA - MODE CHAT avec extraction du résumé seulement
   */
  private parserReponseIA(
    reponseIA: string,
    consultation: Consultation,
  ): AnalyseIA {
    try {
      // Extraire seulement le résumé du cas pour l'affichage structuré
      let resumeCas = '';

      // Chercher la section "1. RÉSUMÉ DU CAS"
      const resumeMatch = reponseIA.match(
        /(?:1\.\s*)?(?:RÉSUMÉ DU CAS|résumé du cas)[:\s]*\n?(.*?)(?=(?:\n\s*(?:2\.|###\s*2|diagnostic|DIAGNOSTIC))|$)/is,
      );

      if (resumeMatch && resumeMatch[1]) {
        resumeCas = resumeMatch[1].trim();
        this.logger.debug(
          `✅ Résumé extrait: ${resumeCas.substring(0, 200)}...`,
        );
      } else {
        // Fallback: prendre les 500 premiers caractères comme résumé
        resumeCas = reponseIA.substring(0, 500) + '...';
        this.logger.debug(`⚠️ Résumé non trouvé, fallback utilisé`);
      }
      // Extraire les autres sections en texte brut
      const diagnosticsComplets =
        this.extraireSection(
          reponseIA,
          'DIAGNOSTICS SUGGÉRÉS',
          'PRISE EN CHARGE',
        ) ||
        this.extraireSection(reponseIA, '2. DIAGNOSTICS', '3.') ||
        null;
      const priseEnChargeComplete =
        this.extraireSection(
          reponseIA,
          'PRISE EN CHARGE IMMÉDIATE',
          'EXAMENS',
        ) ||
        this.extraireSection(reponseIA, '3. PRISE EN CHARGE', '4.') ||
        null;
      const examensComplets =
        this.extraireSection(
          reponseIA,
          'EXAMENS COMPLÉMENTAIRES',
          'ORDONNANCE',
        ) ||
        this.extraireSection(reponseIA, '4. EXAMENS', '5.') ||
        null;
      const ordonnanceComplete =
        this.extraireSection(reponseIA, 'ORDONNANCE PROPOSÉE', 'LIMITATIONS') ||
        this.extraireSection(reponseIA, '5. ORDONNANCE', '6.') ||
        null;
      const limitationsEtQualite =
        this.extraireSection(
          reponseIA,
          'LIMITATIONS ET QUALITÉ',
          'MÉTADONNÉES',
        ) ||
        this.extraireSection(reponseIA, '6. LIMITATIONS', '7.') ||
        null;
      const scoreGraviteDetail =
        this.extraireSection(reponseIA, 'SCORE DE GRAVITÉ', '$FIN$') ||
        this.extraireSection(reponseIA, '8. SCORE', '$FIN$') ||
        null;

      const resultat: AnalyseIA = {
        resumeCas,
        reponseComplete: reponseIA,
        versionAlgorithme: '3.0-CHAT-MODE',
        dateAnalyse: new Date(),
        scoreConfiance: 95,
        tempsAnalyse: 0,
      } as AnalyseIA;

      if (diagnosticsComplets)
        resultat.diagnosticsComplets = diagnosticsComplets;
      if (examensComplets) resultat.examensComplets = examensComplets;
      if (ordonnanceComplete) resultat.ordonnanceComplete = ordonnanceComplete;
      if (priseEnChargeComplete)
        resultat.priseEnChargeComplete = priseEnChargeComplete;
      if (limitationsEtQualite)
        resultat.limitationsEtQualite = limitationsEtQualite;
      if (scoreGraviteDetail) resultat.scoreGraviteDetail = scoreGraviteDetail;

      // EXTRACTION DES MÉTADONNÉES TECHNIQUES (version, date, score, temps) depuis la réponse brute
      try {
        const meta =
          this.extraireSection(
            reponseIA,
            'MÉTADONNÉES TECHNIQUES',
            'SCORE DE GRAVITÉ',
          ) ||
          this.extraireSection(reponseIA, '7. MÉTADONNÉES', '8.') ||
          null;
        if (meta) {
          // versionAlgorithme: 1.0.0
          const versionMatch = meta.match(/versionAlgorithme\s*:\s*([^\n]+)/i);
          if (versionMatch && versionMatch[1]) {
            resultat.versionAlgorithme = versionMatch[1].trim();
          }
          // dateAnalyse: ISO ou date locale
          const dateMatch = meta.match(/dateAnalyse\s*:\s*([^\n]+)/i);
          if (dateMatch && dateMatch[1]) {
            const rawDate = dateMatch[1].trim();
            const parsed = new Date(rawDate);
            resultat.dateAnalyse = isNaN(parsed.getTime()) ? rawDate : parsed;
          }
          // scoreConfiance: 80 - justification: ...
          const scoreMatch = meta.match(/scoreConfiance\s*:\s*(\d{1,3})/i);
          if (scoreMatch && scoreMatch[1]) {
            const sc = Number(scoreMatch[1]);
            if (!isNaN(sc))
              resultat.scoreConfiance = Math.max(0, Math.min(100, sc));
          }
          // tempsAnalyse: 1600 ms
          const tempsMatch = meta.match(/tempsAnalyse\s*:\s*(\d{1,10})/i);
          if (tempsMatch && tempsMatch[1]) {
            const ta = Number(tempsMatch[1]);
            if (!isNaN(ta)) resultat.tempsAnalyse = ta;
          }
        }
      } catch (_) {
        // silencieux: on garde les valeurs par défaut si parsing échoue
      }

      return resultat;
    } catch (error) {
      this.logger.error(
        `Erreur parsing réponse IA: ${error instanceof Error ? error.message : String(error)}`,
      );

      return {
        resumeCas: reponseIA.substring(0, 500) + '...',
        reponseComplete: reponseIA,
        versionAlgorithme: '3.0-CHAT-MODE-FALLBACK',
        dateAnalyse: new Date(),
        scoreConfiance: 75,
        tempsAnalyse: 0,
      };
    }
  }

  /**
   * Analyse intelligente d'une réponse textuelle de l'IA - MODE CHAT
   */
  private analyserReponseTextuelle(
    reponseIA: string,
    consultation?: Consultation,
  ): AnalyseIA {
    // MODE CHAT : Parsing minimal avec réponse complète
    return this.parserReponseIA(
      reponseIA,
      consultation || ({} as Consultation),
    );
  }

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  /**
   * Extraire une section spécifique du texte - OPTIMISÉ POUR CAPTURER TOUT LE CONTENU
   */
  private extraireSection(
    texte: string,
    debutSection: string,
    finSection: string,
  ): string | null {
    try {
      // Format ultra-flexible pour capturer TOUT le contenu de chaque section
      const patterns = [
        // Format principal : capture tout après la section jusqu'à la prochaine section
        new RegExp(
          `\\*\\*${debutSection}\\*\\*[\\s\\S]*?(?=\\*\\*[^\\*]*\\*\\*|$)`,
          'i',
        ),
        // Format alternatif : capture tout après la section jusqu'à la fin
        new RegExp(`\\*\\*${debutSection}\\*\\*[\\s\\S]*`, 'i'),
        // Format avec numérotation : "**1. DIAGNOSTICS SUGGÉRÉS**"
        new RegExp(
          `\\*\\*\\d+\\.\\s*[^\\*]*${debutSection.split(' ').slice(-1)[0]}[^\\*]*\\*\\*[\\s\\S]*?(?=\\*\\*\\d+\\.|$)`,
          'i',
        ),
        // Format simple : capture tout après la section
        new RegExp(`${debutSection}[\\s\\S]*?(?=${finSection}|$)`, 'i'),
        // Format de dernier recours : recherche de la section dans tout le texte
        new RegExp(
          `[^\\*]*${debutSection.split(' ').slice(-1)[0]}[^\\*]*[\\s\\S]*?(?=${finSection.split(' ').slice(-1)[0]}|$)`,
          'i',
        ),
      ];

      for (let i = 0; i < patterns.length; i++) {
        const pattern = patterns[i];
        if (!pattern) continue;

        const match = texte.match(pattern);

        this.logger.debug(`Pattern ${i + 1} pour ${debutSection}: ${pattern}`);

        if (match) {
          this.logger.debug(
            `✅ Match trouvé avec pattern ${i + 1} pour ${debutSection}`,
          );
          this.logger.debug(
            `Texte brut extrait: ${match[0].substring(0, 200)}...`,
          );

          // Nettoyer le texte extrait
          let section = match[0];
          // Supprimer les marqueurs de début
          section = section.replace(/^\*{2,}\d*\.?\s*[^*]*\*{2,}/, '');
          section = section.replace(/^\*{2,}[^*]*\*{2,}/, '');
          section = section.replace(new RegExp(`^${debutSection}`, 'i'), '');
          // Nettoyer les préfixes **Diagnostic**:, **Examen**:, etc.
          section = section.replace(/\*\*[^:]*\*\*:\s*/g, '');
          // Nettoyer tous les marqueurs ** restants au début
          section = section.replace(/^\*{2,}\s*/, '');

          const sectionNettoyee = section.trim();
          this.logger.debug(
            `Section nettoyée pour ${debutSection}: ${sectionNettoyee.substring(0, 200)}...`,
          );

          return sectionNettoyee;
        } else {
          this.logger.debug(
            `❌ Pas de match avec pattern ${i + 1} pour ${debutSection}`,
          );
        }
      }

      return null;
    } catch (error) {
      this.logger.error(
        `Erreur extraction section ${debutSection}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  // MÉTHODES DE PARSING SUPPRIMÉES - VERSION SIMPLIFIÉE (réponse brute)

  /**
   * Parser intelligent pour la prise en charge - extrait les informations médicales précises
   */
  private parserPriseEnChargeTextuelAmeliore(textePriseEnCharge: string): any {
    try {
      this.logger.debug(
        `Parsing intelligent de la prise en charge: ${textePriseEnCharge.substring(0, 200)}...`,
      );

      const result: any = {
        actions: [],
        urgence: 'COURT_TERME',
        surveillance: {
          parametres: [],
          frequence: '',
        },
        objectifs: [],
      };

      const lignes = textePriseEnCharge
        .split('\n')
        .filter((ligne) => ligne.trim());

      for (let i = 0; i < lignes.length; i++) {
        const ligne = lignes[i];
        if (!ligne) continue;

        // Extraire l'urgence
        if (ligne.match(/Urgence:/i)) {
          const urgenceMatch = ligne.match(/Urgence:\s*(.+)/i);
          if (urgenceMatch && urgenceMatch[1]) {
            const urgence = urgenceMatch[1].trim().toUpperCase();
            if (['IMMEDIAT', 'COURT_TERME', 'MOYEN_TERME'].includes(urgence)) {
              result.urgence = urgence;
            }
          }
        }

        // Extraire les actions
        if (ligne.match(/Actions:/i)) {
          const actionsMatch = ligne.match(/Actions:\s*(.+)/i);
          if (actionsMatch && actionsMatch[1]) {
            result.actions = [actionsMatch[1].trim()];
          }
        }

        // Extraire les paramètres de surveillance
        if (ligne.match(/Paramètres:/i)) {
          const paramMatch = ligne.match(/Paramètres:\s*(.+)/i);
          if (paramMatch && paramMatch[1]) {
            result.surveillance.parametres = [paramMatch[1].trim()];
          }
        }

        // Extraire la fréquence de surveillance
        if (ligne.match(/Fréquence:/i)) {
          const freqMatch = ligne.match(/Fréquence:\s*(.+)/i);
          if (freqMatch && freqMatch[1]) {
            result.surveillance.frequence = freqMatch[1].trim();
          }
        }

        // Extraire les objectifs
        if (ligne.match(/Objectifs:/i)) {
          const objMatch = ligne.match(/Objectifs:\s*(.+)/i);
          if (objMatch && objMatch[1]) {
            result.objectifs = [objMatch[1].trim()];
          }
        }
      }

      // Nettoyer et valider les valeurs
      if (result.actions.length === 0) {
        result.actions = [textePriseEnCharge.substring(0, 200) + '...'];
      }
      if (result.surveillance.parametres.length === 0) {
        result.surveillance.parametres = ['Analyse médicale IA'];
      }
      if (!result.surveillance.frequence) {
        result.surveillance.frequence = 'Selon prescription';
      }
      if (result.objectifs.length === 0) {
        result.objectifs = ['Évaluation diagnostique'];
      }

      this.logger.debug(
        `Prise en charge intelligente extraite: ${result.actions.length} actions, urgence: ${result.urgence}`,
      );
      return result;
    } catch (error) {
      this.logger.error(
        `Erreur parser prise en charge intelligent: ${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        actions: ['Évaluation médicale'],
        urgence: 'COURT_TERME',
        surveillance: {
          parametres: ['État général'],
          frequence: 'Toutes les 6 heures',
        },
        objectifs: ["Amélioration de l'état du patient"],
      };
    }
  }

  // Méthodes de normalisation et d'extraction supprimées - Approche simplifiée utilisée

  /**
   * Extraction par mots-clés pour les ordonnances
   * DÉSACTIVÉE - L'IA génère ses propres ordonnances
   */
  private extraireOrdonnancesParMotsCles(reponseIA: string): any[] {
    // L'IA génère ses propres ordonnances basées sur l'analyse de la consultation
    return [];
  }

  /**
   * Extraire des arguments depuis le résumé
   */
  private extraireArguments(resume: string, motCle: string): string {
    try {
      const phrases = resume
        .split('.')
        .filter((phrase) =>
          phrase.toLowerCase().includes(motCle.toLowerCase()),
        );
      if (phrases.length > 0 && phrases[0]) {
        return phrases[0].trim();
      }
      return `Présence de ${motCle}`;
    } catch (error) {
      return `Symptôme ${motCle} identifié`;
    }
  }

  /**
   * Convertit proprement une valeur en chaîne lisible (évite [object Object])
   */
  private stringifyValue(val: any): string {
    try {
      if (val === null || val === undefined) return 'Non renseigné';
      if (val instanceof Date) return val.toISOString();
      const type = typeof val;
      if (type === 'object') {
        return JSON.stringify(val);
      }
      return String(val);
    } catch (error) {
      try {
        return JSON.stringify(val);
      } catch {
        return String(val);
      }
    }
  }

  /**
   * Capitaliser la première lettre
   */
  private capitaliserPremiereLettre(str: string): string {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  }

  /**
   * Déterminer le type d'examen
   */
  private determinerTypeExamen(nomExamen: string): string {
    const nom = nomExamen.toLowerCase();
    if (nom.includes('ecg') || nom.includes('électro')) return 'CARDIOLOGIE';
    if (nom.includes('scanner') || nom.includes('ct')) return 'SCANNER';
    if (nom.includes('irm') || nom.includes('mri')) return 'IRM';
    if (nom.includes('échographie') || nom.includes('echo'))
      return 'ÉCHOGRAPHIE';
    if (nom.includes('radio') || nom.includes('x-ray')) return 'RADIOGRAPHIE';
    if (
      nom.includes('sang') ||
      nom.includes('biologie') ||
      nom.includes('troponine')
    )
      return 'BIOLOGIE_CLINIQUE';
    if (nom.includes('endoscopie') || nom.includes('fibroscopie'))
      return 'ENDOSCOPIE';
    if (nom === 'biologie_clinique' || nom === 'biologie') return 'Biologie';
    if (nom === 'imagerie' || nom === 'image') return 'Imagerie';
    if (nom === 'microbiologie' || nom.includes('microbio'))
      return 'Microbiologie';
    return 'AUTRE';
  }

  /**
   * Générer les référentiels utilisés
   */
  private genererReferentielsUtilises(): string[] {
    return [
      'HAS - Haute Autorité de Santé',
      'OMS - Organisation mondiale de la santé',
      "SFAR - Société française d'anesthésie et de réanimation",
      'ESC - European Society of Cardiology',
      'AHA - American Heart Association',
      'SPLF - Société de pneumologie de langue française',
      'SFN - Société française de neurologie',
      'SFP - Société française de psychiatrie',
    ];
  }

  /**
   * Structure une réponse parsée depuis JSON - MODE BRUT PUR
   */
  private structurerReponseParsed(
    parsedResponse: any,
    reponseIA: string,
  ): AnalyseIA {
    return {
      // MODE BRUT PUR : SEUL CHAMP NÉCESSAIRE
      resumeCas: parsedResponse.resumeCas || reponseIA || 'Analyse IA en cours',

      // Métadonnées techniques minimales
      versionAlgorithme: '2.0-BRUT-PUR',
      dateAnalyse: new Date(),
      scoreConfiance: 75,
      tempsAnalyse: 2000,

      // Limitations optionnelles
      limitations: {
        qualiteDonnees: 'BONNE',
        facteursBiais: ['Analyse automatique'],
        recommandationsIA: ['Confirmation médicale requise'],
      },
    };
  }

  /**
   * Normalise l'analyse IA - MODE BRUT PUR
   */
  private normaliserAnalyseIA(analyse: AnalyseIA): AnalyseIA {
    const clone: any = JSON.parse(JSON.stringify(analyse || {}));

    // MODE BRUT PUR : Normalisation simplifiée
    if (typeof clone.resumeCas === 'string') {
      clone.resumeCas = clone.resumeCas.trim();
    }

    if (typeof clone.scoreConfiance !== 'number' || isNaN(clone.scoreConfiance))
      clone.scoreConfiance = 75;
    clone.scoreConfiance = Math.max(0, Math.min(100, clone.scoreConfiance));

    if (!clone.dateAnalyse) {
      clone.dateAnalyse = new Date();
    }

    if (!clone.versionAlgorithme) {
      clone.versionAlgorithme = '2.0-BRUT-PUR';
    }

    return clone as AnalyseIA;
  }

  /**
   * Génère une analyse par défaut en cas d'erreur - MODE BRUT PUR
   */
  private genererAnalyseParDefaut(consultationId: number): AnalyseIA {
    return {
      // MODE BRUT PUR : SEUL CHAMP NÉCESSAIRE
      resumeCas:
        "Erreur technique - L'IA n'a pas pu analyser cette consultation. Veuillez réessayer.",

      // Métadonnées techniques minimales
      versionAlgorithme: '2.0-BRUT-PUR-ERREUR',
      dateAnalyse: new Date(),
      scoreConfiance: 0,
      tempsAnalyse: 0,

      // Limitations optionnelles
      limitations: {
        qualiteDonnees: 'LIMITEE',
        facteursBiais: ["Erreur technique - L'IA n'a pas pu analyser"],
        recommandationsIA: [
          "Réessayer l'analyse pour obtenir une réponse personnalisée",
        ],
      },
    };
  }

  /**
   * Calcule le score de confiance de l'analyse
   */
  private calculerScoreConfianceAnalyse(
    consultation: Consultation,
    triggerSource: string,
  ): number {
    let score = 50;

    if (consultation.motifEtPlaintes) score += 10;
    if (consultation.histoireMaladie) score += 5;
    if (consultation.antecedents) score += 5;
    if (consultation.etatGeneral) score += 10;
    if (consultation.signesVitaux) score += 10;
    // ❌ SUPPRIMÉ : analyseClinique

    if (!consultation.motifEtPlaintes) score -= 20;
    if (!consultation.etatGeneral) score -= 10;
    if (!consultation.signesVitaux) score -= 10;

    switch (triggerSource) {
      case 'PLAINTES':
        if (consultation.motifEtPlaintes) score += 5;
        break;
      case 'SIGNES_VITAUX':
        if (consultation.signesVitaux) score += 10;
        break;
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Génère un résumé intelligent basé sur les données cliniques
   */
  private genererResumeIntelligent(consultation: Consultation): string {
    const age = consultation.patient?.dateOfBirth
      ? this.calculerAge(consultation.patient.dateOfBirth)
      : 'Non renseigné';

    const plaintes = consultation.motifEtPlaintes || '';
    const antecedents = consultation.antecedents || '';
    const signesVitaux = consultation.signesVitaux || '';
    const etatGeneral = consultation.etatGeneral || '';

    const safePatientName = this.sanitizePromptInput(
      `${consultation.patient?.firstName || ''} ${consultation.patient?.lastName || ''}`.trim(),
    );

    let resume = `Patient ${safePatientName} (${age} ans, ${consultation.patient?.gender || 'Non renseigné'})`;

    if (plaintes) {
      resume += ` se présente pour ${plaintes.toLowerCase()}. `;
    }

    if (antecedents) {
      resume += `Antécédents personnels : ${antecedents}. `;
    }

    if (signesVitaux) {
      resume += `Signes vitaux : ${signesVitaux}. `;
    }

    if (etatGeneral) {
      resume += `État général : ${etatGeneral}. `;
    }

    if (consultation.niveauUrgence) {
      resume += `Niveau d'urgence évalué : ${consultation.niveauUrgence}. `;
    }

    return resume.trim();
  }

  /**
   * Calcule l'âge à partir de la date de naissance
   */
  private calculerAge(dateOfBirth: Date): number {
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birthDate.getDate())
    ) {
      age--;
    }

    return age;
  }

  /**
   * Détermine la spécialité médicale basée sur le département
   */
  private getSpecialiteFromDepartment(
    nomDepartement: string,
    typeDepartement: string,
  ): string {
    const specialites: { [key: string]: string } = {
      Urgences: "Médecine d'Urgence - Prise en charge des situations critiques",
      Cardiologie: 'Cardiologie - Maladies cardiovasculaires',
      Pneumologie: 'Pneumologie - Maladies respiratoires',
      Neurologie: 'Neurologie - Maladies du système nerveux',
      Psychiatrie: 'Psychiatrie - Troubles mentaux et comportementaux',
      Pédiatrie: 'Pédiatrie - Soins aux enfants',
      Gynécologie: 'Gynécologie - Santé féminine',
      Chirurgie: 'Chirurgie générale et spécialisée',
      'Médecine interne': 'Médecine interne - Pathologies générales',
      Gériatrie: 'Gériatrie - Soins aux personnes âgées',
    };

    return specialites[nomDepartement] || 'Médecine générale';
  }

  /**
   * Génère des instructions spécialisées selon le département
   */
  private getInstructionsSpecifiquesDepartement(
    nomDepartement: string,
    typeDepartement: string,
  ): string {
    const instructions: { [key: string]: string } = {
      Urgences:
        "INSTRUCTIONS SPÉCIALISÉES URGENCES:\n- Prioriser selon l'échelle de gravité (CCMU, NEWS)\n- Évaluer l'instabilité vitale immédiate\n- Considérer les diagnostics différentiels critiques\n- Planifier la surveillance et le suivi\n- CHIRURGIE D'URGENCE: Évaluer systématiquement laparotomie exploratrice (péritonite, hémorragie), craniotomie (HTIC), thoracotomie (hémothorax), césarienne (souffrance fœtale)\n- Référentiels: SFMU - Médecine d'urgence, OMS - Soins d'urgence",

      Cardiologie:
        'INSTRUCTIONS SPÉCIALISÉES CARDIOLOGIE:\n- Évaluer la fonction cardiaque (FEVG, coronaires, valves)\n- Considérer les facteurs de risque cardiovasculaires\n- Planifier la surveillance cardiaque\n- CHIRURGIE CARDIAQUE: Pontage coronarien (sténoses critiques), remplacement valvulaire (IA/IM sévère), péricardotomie (tamponnade), transplantation cardiaque\n- Référentiels: ESC - Guidelines cardiologiques, AHA - Guidelines cardiovasculaires',

      Pneumologie:
        'INSTRUCTIONS SPÉCIALISÉES PNEUMOLOGIE:\n- Évaluer la fonction respiratoire (EFR, gazométrie)\n- Considérer les facteurs environnementaux\n- Planifier la surveillance respiratoire\n- CHIRURGIE THORACIQUE: Lobectomie (cancer bronchique), segmentectomie, drainage pleural (pneumothorax), décortication pleurale, transplantation pulmonaire\n- Référentiels: SPLF - Société de pneumologie, OMS - Maladies respiratoires',

      Neurologie:
        "INSTRUCTIONS SPÉCIALISÉES NEUROLOGIE:\n- Évaluer l'état neurologique (GCS, déficits focaux)\n- Considérer les signes de localisation\n- Planifier la surveillance neurologique\n- NEUROCHIRURGIE: Craniotomie d'évacuation (hématome), dérivation VP (hydrocéphalie), laminectomie (compression médullaire), clippage anévrisme, exérèse tumorale\n- Référentiels: SFN - Société française de neurologie, AAN - American Academy of Neurology",

      Psychiatrie:
        "INSTRUCTIONS SPÉCIALISÉES PSYCHIATRIE:\n- Évaluer l'état mental (MMSE, échelles)\n- Considérer les facteurs de risque suicidaire\n- Planifier la surveillance psychiatrique\n- INTERVENTIONS SPÉCIALISÉES: Électroconvulsivothérapie (dépression résistante), stimulation cérébrale profonde, chirurgie stéréotaxique (TOC sévère)\n- Référentiels: SFP - Société française de psychiatrie, APA - American Psychiatric Association",

      'Chirurgie générale':
        "INSTRUCTIONS SPÉCIALISÉES CHIRURGIE GÉNÉRALE:\n- Évaluer l'indication opératoire (bénéfice/risque)\n- Préparer le bilan préopératoire complet\n- Planifier la technique chirurgicale optimale\n- INTERVENTIONS COURANTES: Appendicectomie, cholécystectomie, herniorraphie, résections digestives, mastectomie, thyroïdectomie\n- Référentiels: AFC - Association française de chirurgie, SFCD - Société française de chirurgie digestive",

      Gynécologie:
        'INSTRUCTIONS SPÉCIALISÉES GYNÉCOLOGIE:\n- Évaluer le statut hormonal et reproductif\n- Considérer la grossesse (β-HCG systématique)\n- Planifier la surveillance gynécologique\n- CHIRURGIE GYNÉCOLOGIQUE: Césarienne, hystérectomie, kystectomie ovarienne, cure prolapsus, conisation, mastectomie prophylactique\n- Référentiels: CNGOF - Collège national des gynécologues obstétriciens français',

      Orthopédie:
        'INSTRUCTIONS SPÉCIALISÉES ORTHOPÉDIE:\n- Évaluer la fonction articulaire et osseuse\n- Considérer les mécanismes traumatiques\n- Planifier la rééducation fonctionnelle\n- CHIRURGIE ORTHOPÉDIQUE: Prothèses articulaires, ostéosynthèses, arthroscopies, arthrodèses, amputations, greffes osseuses\n- Référentiels: SOFCOT - Société française de chirurgie orthopédique et traumatologique',
    };

    return (
      instructions[nomDepartement] ||
      "INSTRUCTIONS GÉNÉRALES:\n- Évaluer l'état général du patient\n- Considérer les facteurs de risque\n- Planifier la surveillance appropriée\n- CHIRURGIE GÉNÉRALE: Évaluer systématiquement les indications chirurgicales selon les diagnostics posés\n- Référentiels: HAS - Haute Autorité de Santé, OMS - Organisation mondiale de la santé"
    );
  }

  /**
   * Formate les antécédents du patient
   */
  private formaterAntecedentsPatient(patient: Patient): string {
    if (!patient) return 'Aucun antécédent disponible';

    let antecedents = '';

    if (patient.antecedentsMedicaux) {
      antecedents += `Antécédents médicaux: ${patient.antecedentsMedicaux}. `;
    }

    if (patient.antecedentsChirurgicaux) {
      antecedents += `Antécédents chirurgicaux: ${patient.antecedentsChirurgicaux}. `;
    }

    if (patient.antecedentsFamiliaux) {
      antecedents += `Antécédents familiaux: ${patient.antecedentsFamiliaux}. `;
    }

    if (patient.allergies) {
      antecedents += `Allergies: ${patient.allergies}. `;
    }

    return antecedents || 'Aucun antécédent spécifique renseigné';
  }

  /**
   * Formate les données cliniques complètes
   */
  private formaterDonneesCliniquesCompletes(
    consultation: Consultation,
  ): string {
    const maxLen = Number(
      this.configService.get('OPENAI_CLINICAL_SECTION_MAXLEN') || 0,
    );
    const truncate = (val: any) => {
      const s = this.stringifyValue(val);
      if (!maxLen || maxLen <= 0) return s;
      return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
    };
    return `
    ANTÉCÉDENTS PATIENT:
    ${truncate(consultation.patient ? this.formaterAntecedentsPatient(consultation.patient) : 'Aucun antécédent disponible')}

    ANAMNÈSE:
    - Motif et plaintes: ${truncate(consultation.motifEtPlaintes)}
    - Histoire de la maladie: ${truncate(consultation.histoireMaladie)}
    - Antécédents: ${truncate(consultation.antecedents)}
    - Complément d'anamnèse: ${truncate(consultation.complementAnamnese)}

    EXAMEN PHYSIQUE:
    - État général: ${truncate(consultation.etatGeneral)}
    - Signes vitaux: ${truncate(consultation.signesVitaux)}
    - Tête et cou: ${truncate(consultation.teteEtCou)}
    - Thorax: ${truncate(consultation.thorax)}
    - Abdomen: ${truncate(consultation.abdomen)}
    - Membres supérieurs: ${truncate(consultation.membreSuperieur)}
    - Membres inférieurs: ${truncate(consultation.membreInferieur)}
    - Autres particularités: ${truncate(consultation.autresParticularites)}

    DONNÉES STRUCTURÉES:
    - Antécédents structurés: ${truncate(consultation.antecedents)}
    - Signes vitaux structurés: ${truncate(consultation.signesVitaux)}

    ANALYSE CLINIQUE:
    - Analyse clinique: Non renseigné (champ supprimé)
    - Hypothèse diagnostique: ${truncate(consultation.hypotheseDiagnostique || 'Aucune')}
    - Temps de consultation: ${truncate(consultation.tempsConsultation ?? 'Non renseigné')} minutes

    SCORES CLINIQUES:
    ${truncate(consultation.scoresCliniques ? JSON.stringify(consultation.scoresCliniques) : 'Aucun score clinique disponible')}

    EXAMEN NEUROLOGIQUE COMPLET:
    ${truncate(consultation.examenNeurologiqueComplet ? JSON.stringify(consultation.examenNeurologiqueComplet) : 'Examen neurologique non réalisé')}

    EXAMEN PSYCHIATRIQUE:
    ${truncate(consultation.examenPsychiatrique ? JSON.stringify(consultation.examenPsychiatrique) : 'Examen psychiatrique non réalisé')}
        `;
  }

  /**
   * Formate les données détaillées pour une analyse plus précise
   */
  private formaterDonneesDetaillees(consultation: Consultation): string {
    const maxLen = Number(
      this.configService.get('OPENAI_CLINICAL_SECTION_MAXLEN') || 0,
    );
    const truncate = (val: any) => {
      const s = this.stringifyValue(val);
      if (!maxLen || maxLen <= 0) return s;
      return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
    };
    let donneesDetaillees = '';

    donneesDetaillees += `\n=== ANTÉCÉDENTS PATIENT DÉTAILLÉS ===\n`;
    donneesDetaillees += truncate(
      consultation.patient
        ? this.formaterAntecedentsPatient(consultation.patient)
        : 'Aucun antécédent disponible',
    );

    donneesDetaillees += `\n=== DONNÉES DÉMOGRAPHIQUES DÉTAILLÉES ===\n`;
    donneesDetaillees += `Âge exact: ${truncate(consultation.patient?.dateOfBirth ? this.calculerAge(consultation.patient.dateOfBirth) : 'Non renseigné')} ans\n`;
    donneesDetaillees += `Genre: ${truncate(consultation.patient?.gender || 'Non renseigné')}\n`;
    donneesDetaillees += `Date de naissance: ${truncate(consultation.patient?.dateOfBirth || 'Non renseigné')}\n`;

    if (consultation.antecedents) {
      donneesDetaillees += `\n=== ANTÉCÉDENTS DÉTAILLÉS ===\n`;
      donneesDetaillees += `Antécédents: ${truncate(consultation.antecedents)}\n`;
    }

    if (consultation.signesVitaux) {
      donneesDetaillees += `\n=== SIGNES VITAUX DÉTAILLÉS ===\n`;
      donneesDetaillees += `Signes vitaux: ${truncate(consultation.signesVitaux)}\n`;
    }

    // ❌ SUPPRIMÉ : analyseClinique

    donneesDetaillees += `\n=== SCORES CLINIQUES ===\n`;
    donneesDetaillees += truncate(
      consultation.scoresCliniques
        ? JSON.stringify(consultation.scoresCliniques)
        : 'Aucun score clinique disponible',
    );

    donneesDetaillees += `\n=== EXAMEN NEUROLOGIQUE COMPLET ===\n`;
    donneesDetaillees += truncate(
      consultation.examenNeurologiqueComplet
        ? JSON.stringify(consultation.examenNeurologiqueComplet)
        : 'Examen neurologique non réalisé',
    );

    donneesDetaillees += `\n=== EXAMEN PSYCHIATRIQUE ===\n`;
    donneesDetaillees += truncate(
      consultation.examenPsychiatrique
        ? JSON.stringify(consultation.examenPsychiatrique)
        : 'Examen psychiatrique non réalisé',
    );

    donneesDetaillees += `\n=== CONTEXTE ENVIRONNEMENTAL ===\n`;
    donneesDetaillees += `Département: ${truncate(`${consultation.department?.name} (${consultation.department?.type})`)}\n`;
    donneesDetaillees += `Médecin: ${truncate(
      `${consultation.medecin?.identity?.fullName || consultation.medecin?.identity?.email || 'Non renseigné'} (${
        consultation.medecin
          ?.getActiveRoles?.()
          .map((r) => r.role)
          .join(', ') || 'N/A'
      })`,
    )}\n`;
    donneesDetaillees += `Niveau d'urgence: ${truncate(consultation.niveauUrgence || 'Non spécifié')}\n`;
    donneesDetaillees += `Date de consultation: ${truncate(consultation.createdAt || 'Non renseigné')}\n`;

    return donneesDetaillees;
  }

  /**
   * Extraction PURE des médicaments - préserve EXACTEMENT les réponses de l'IA
   */
  private extractionPureMedicaments(texteMedicament: string): any[] {
    try {
      this.logger.debug(`Extraction PURE sans transformation...`);

      // Chercher la section "ORDONNANCE PROPOSÉE" ou "ordonnanceProposee"
      const sectionOrdonnance =
        this.extraireSection(
          texteMedicament,
          'ORDONNANCE PROPOSÉE',
          'LIMITATIONS',
        ) ||
        this.extraireSection(
          texteMedicament,
          'ordonnanceProposee',
          'limitations',
        ) ||
        this.extraireSection(texteMedicament, '5. ORDONNANCE', '6.') ||
        texteMedicament; // Si pas de section, utiliser tout le texte

      const medicaments = [];
      const lignes = sectionOrdonnance.split('\n');
      let medicamentActuel: any = null;

      for (let i = 0; i < lignes.length; i++) {
        const ligne = lignes[i]?.trim();
        if (!ligne) continue;

        // Détecter un nouveau médicament (formats variés)
        if (
          ligne.match(/^-\s*nom\s*:\s*(.+)/i) ||
          ligne.match(/^\d+\.\s*(.+?)(?:\s*:|\s*-)/i) ||
          (ligne.match(/^(.+?)\s*:/i) &&
            !ligne.includes('dci') &&
            !ligne.includes('forme'))
        ) {
          // Sauvegarder le médicament précédent
          if (medicamentActuel && medicamentActuel.nom) {
            medicaments.push(medicamentActuel);
          }

          // Créer un nouveau médicament VIDE (pas de valeurs par défaut)
          medicamentActuel = {
            nom: '',
            dci: '',
            forme: '',
            dosage: '',
            frequence: '',
            duree: '',
            voieAdministration: '',
            indication: '',
            contrindications: [],
            effetsIndesirables: [],
            surveillance: [],
            interactions: [],
            referenceMedicale: 'IA',
            coutEstime: 5,
          };

          // Extraire le nom EXACTEMENT comme l'IA l'a écrit
          const nomMatch =
            ligne.match(/^-\s*nom\s*:\s*(.+)/i) ||
            ligne.match(/^\d+\.\s*(.+?)(?:\s*:|\s*-)/i) ||
            ligne.match(/^(.+?)\s*:/i);
          if (nomMatch && nomMatch[1]) {
            medicamentActuel.nom = nomMatch[1].trim();
          }
        } else if (medicamentActuel) {
          // Extraire les champs EXACTEMENT comme l'IA les a écrits
          this.extraireChampPur(ligne, medicamentActuel);
        }
      }

      // Ajouter le dernier médicament
      if (medicamentActuel && medicamentActuel.nom) {
        medicaments.push(medicamentActuel);
      }

      // Ne garder que les médicaments avec au moins un nom
      const medicamentsValides = medicaments.filter(
        (med) => med.nom && med.nom.trim(),
      );

      this.logger.debug(
        `Extraction pure: ${medicamentsValides.length} médicaments extraits`,
      );
      return medicamentsValides;
    } catch (error) {
      this.logger.error(
        `Erreur extraction pure: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  /**
   * Extraire un champ EXACTEMENT comme l'IA l'a écrit (sans transformation)
   */
  private extraireChampPur(ligne: string, medicament: any): void {
    // DCI - EXACTEMENT comme écrit par l'IA
    const dciMatch = ligne.match(/(?:dci|DCI)\s*:\s*(.+)/i);
    if (dciMatch && dciMatch[1] && dciMatch[1].trim() !== '') {
      medicament.dci = dciMatch[1].trim();
    }

    // Forme - EXACTEMENT comme écrit par l'IA
    const formeMatch = ligne.match(/forme\s*:\s*(.+)/i);
    if (formeMatch && formeMatch[1] && formeMatch[1].trim() !== '') {
      medicament.forme = formeMatch[1].trim();
    }

    // Dosage - EXACTEMENT comme écrit par l'IA
    const dosageMatch = ligne.match(/dosage\s*:\s*(.+)/i);
    if (dosageMatch && dosageMatch[1] && dosageMatch[1].trim() !== '') {
      medicament.dosage = dosageMatch[1].trim();
    }

    // Fréquence - EXACTEMENT comme écrit par l'IA
    const frequenceMatch = ligne.match(/(?:frequence|fréquence)\s*:\s*(.+)/i);
    if (
      frequenceMatch &&
      frequenceMatch[1] &&
      frequenceMatch[1].trim() !== ''
    ) {
      medicament.frequence = frequenceMatch[1].trim();
    }

    // Durée - EXACTEMENT comme écrit par l'IA
    const dureeMatch = ligne.match(/(?:duree|durée)\s*:\s*(.+)/i);
    if (dureeMatch && dureeMatch[1] && dureeMatch[1].trim() !== '') {
      medicament.duree = dureeMatch[1].trim();
    }

    // Voie d'administration - EXACTEMENT comme écrit par l'IA
    const voieMatch = ligne.match(/voieAdministration\s*:\s*(.+)/i);
    if (voieMatch && voieMatch[1] && voieMatch[1].trim() !== '') {
      medicament.voieAdministration = voieMatch[1].trim();
    }

    // Indication - EXACTEMENT comme écrit par l'IA
    const indicationMatch = ligne.match(/indication\s*:\s*(.+)/i);
    if (
      indicationMatch &&
      indicationMatch[1] &&
      indicationMatch[1].trim() !== ''
    ) {
      medicament.indication = indicationMatch[1].trim();
    }

    // Contre-indications - EXACTEMENT comme écrit par l'IA
    const contrMatch = ligne.match(/contrindications\s*:\s*(.+)/i);
    if (contrMatch && contrMatch[1] && contrMatch[1].trim() !== '') {
      medicament.contrindications = [contrMatch[1].trim()];
    }

    // Effets indésirables - EXACTEMENT comme écrit par l'IA
    const effetsMatch = ligne.match(/effetsIndesirables\s*:\s*(.+)/i);
    if (effetsMatch && effetsMatch[1] && effetsMatch[1].trim() !== '') {
      medicament.effetsIndesirables = [effetsMatch[1].trim()];
    }

    // Surveillance - EXACTEMENT comme écrit par l'IA
    const survMatch = ligne.match(/surveillance\s*:\s*(.+)/i);
    if (survMatch && survMatch[1] && survMatch[1].trim() !== '') {
      medicament.surveillance = [survMatch[1].trim()];
    }
  }

  /**
   * Créer un diagnostic avec le contenu brut de l'IA (fallback)
   */
  private creerDiagnosticAvecContenuBrut(resultatIA: string): any[] {
    this.logger.debug(`Création d'un diagnostic avec contenu brut IA`);

    return [
      {
        diagnostic: "Diagnostic basé sur l'analyse IA",
        probabilite: 85,
        arguments: ['Analyse clinique complète disponible'],
        etiologie: ["Étiologie détaillée dans l'analyse IA"],
        codeICD10: 'Z00.0 - Examen médical général',
        niveauConfiance: 'MOYEN',
        referencesMedicales: ['Analyse IA structurée'],
      },
    ];
  }

  /**
   * Créer un examen avec le contenu brut de l'IA (fallback)
   */
  private creerExamenAvecContenuBrut(resultatIA: string): any[] {
    this.logger.debug(`Création d'un examen avec contenu brut IA`);

    return [
      {
        titre: 'Examen clinique recommandé',
        type: 'Autre',
        description: "Examen basé sur l'analyse IA des données cliniques",
        urgence: 'COURT_TERME',
        justification: "Recommandation basée sur l'analyse IA",
        resultatAttendu: 'Résultats selon protocole médical standard',
      },
    ];
  }

  /**
   * Créer une prise en charge avec le contenu brut de l'IA (fallback)
   */
  private creerPriseEnChargeAvecContenuBrut(resultatIA: string): any {
    this.logger.debug(`Création d'une prise en charge avec contenu brut IA`);

    return {
      actions: [
        'Évaluation clinique immédiate',
        'Bilan biologique selon protocole',
      ],
      urgence: 'COURT_TERME',
      surveillance: {
        parametres: ['Signes vitaux', 'Paramètres cliniques'],
        frequence: 'Selon protocole médical',
      },
      objectifs: ['Stabilisation du patient', 'Diagnostic précis'],
    };
  }

  /**
   * Créer un médicament avec le contenu brut de l'IA (fallback)
   */
  private creerMedicamentAvecContenuBrut(texteMedicament: string): any[] {
    this.logger.debug(`Création d'un médicament avec contenu brut IA`);

    return [
      {
        nom: 'Médicament selon protocole',
        dci: 'À déterminer selon indication',
        forme: 'Forme adaptée au patient',
        dosage: 'Dosage selon protocole médical',
        frequence: 'Fréquence selon protocole',
        duree: 'Durée selon évolution clinique',
        voieAdministration: 'Voie adaptée au patient',
        indication: 'Traitement selon analyse clinique IA',
        contrindications: ['Contre-indications à vérifier'],
        effetsIndesirables: ['Surveillance des effets indésirables'],
        surveillance: ['Surveillance clinique et biologique'],
        interactions: ['Interactions à vérifier'],
        referenceMedicale: 'Protocole médical standard',
        coutEstime: 0,
      },
    ];
  }

  /**
   * Extraction directe des médicaments par sections (ancienne méthode)
   */
  private extractionDirecteMedicaments(texteMedicament: string): any[] {
    try {
      this.logger.debug(`Extraction directe des médicaments...`);

      // Chercher la section "ORDONNANCE PROPOSÉE"
      const sectionOrdonnance = this.extraireSection(
        texteMedicament,
        'ORDONNANCE PROPOSÉE',
        'LIMITATIONS ET QUALITÉ',
      );
      if (!sectionOrdonnance) {
        this.logger.debug('Section ordonnance non trouvée');
        return [];
      }

      // Diviser en médicaments individuels
      const lignes = sectionOrdonnance
        .split('\n')
        .filter((ligne) => ligne.trim());
      const medicaments = [];
      let medicamentActuel: any = null;

      for (const ligne of lignes) {
        // Détecter un nouveau médicament
        if (ligne.match(/^-\s*nom:/i) || ligne.match(/^-\s*nom\s*:/i)) {
          // Sauvegarder le médicament précédent
          if (medicamentActuel && medicamentActuel.nom) {
            medicaments.push(medicamentActuel);
          }

          // Créer un nouveau médicament
          medicamentActuel = {
            nom: '',
            dci: '',
            forme: '',
            dosage: '',
            frequence: '',
            duree: '',
            voieAdministration: 'Orale',
            indication: '',
            contrindications: [],
            effetsIndesirables: [],
            surveillance: [],
            interactions: [],
            referenceMedicale: 'IA',
            coutEstime: 5,
          };

          // Extraire le nom
          const nomMatch = ligne.match(/^-\s*nom\s*:\s*(.+)/i);
          if (nomMatch && nomMatch[1]) {
            medicamentActuel.nom = nomMatch[1].trim();
          }
        } else if (medicamentActuel) {
          // Extraire les autres champs
          this.extraireChampMedicament(ligne, medicamentActuel);
        }
      }

      // Ajouter le dernier médicament
      if (medicamentActuel && medicamentActuel.nom) {
        medicaments.push(medicamentActuel);
      }

      this.logger.debug(
        `Extraction directe: ${medicaments.length} médicaments trouvés`,
      );
      return medicaments;
    } catch (error) {
      this.logger.error(
        `Erreur extraction directe: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  /**
   * Extraire un champ spécifique d'un médicament
   */
  private extraireChampMedicament(ligne: string, medicament: any): void {
    // DCI
    const dciMatch = ligne.match(/^-\s*dci\s*:\s*(.+)/i);
    if (dciMatch && dciMatch[1]) {
      medicament.dci = dciMatch[1].trim();
    }

    // Forme
    const formeMatch = ligne.match(/^-\s*forme\s*:\s*(.+)/i);
    if (formeMatch && formeMatch[1]) {
      medicament.forme = formeMatch[1].trim();
    }

    // Dosage
    const dosageMatch = ligne.match(/^-\s*dosage\s*:\s*(.+)/i);
    if (dosageMatch && dosageMatch[1]) {
      medicament.dosage = dosageMatch[1].trim();
    }

    // Fréquence
    const frequenceMatch = ligne.match(/^-\s*frequence\s*:\s*(.+)/i);
    if (frequenceMatch && frequenceMatch[1]) {
      medicament.frequence = frequenceMatch[1].trim();
    }

    // Durée
    const dureeMatch = ligne.match(/^-\s*duree\s*:\s*(.+)/i);
    if (dureeMatch && dureeMatch[1]) {
      medicament.duree = dureeMatch[1].trim();
    }

    // Voie d'administration
    const voieMatch = ligne.match(/^-\s*voieAdministration\s*:\s*(.+)/i);
    if (voieMatch && voieMatch[1]) {
      medicament.voieAdministration = voieMatch[1].trim();
    }

    // Indication
    const indicationMatch = ligne.match(/^-\s*indication\s*:\s*(.+)/i);
    if (indicationMatch && indicationMatch[1]) {
      medicament.indication = indicationMatch[1].trim();
    }

    // Contre-indications
    const contrMatch = ligne.match(/^-\s*contrindications\s*:\s*(.+)/i);
    if (contrMatch && contrMatch[1]) {
      medicament.contrindications = [contrMatch[1].trim()];
    }

    // Effets indésirables
    const effetsMatch = ligne.match(/^-\s*effetsIndesirables\s*:\s*(.+)/i);
    if (effetsMatch && effetsMatch[1]) {
      medicament.effetsIndesirables = [effetsMatch[1].trim()];
    }

    // Surveillance
    const survMatch = ligne.match(/^-\s*surveillance\s*:\s*(.+)/i);
    if (survMatch && survMatch[1]) {
      medicament.surveillance = [survMatch[1].trim()];
    }
  }

  /**
   * Fusionner les médicaments en évitant les doublons
   */
  private fusionnerMedicaments(
    medicaments1: any[],
    medicaments2: any[],
  ): any[] {
    const medicamentsFusionnes = [...medicaments1];

    for (const med2 of medicaments2) {
      // Vérifier si le médicament existe déjà (par nom)
      const existe = medicamentsFusionnes.some(
        (med1) => med1.nom.toLowerCase() === med2.nom.toLowerCase(),
      );

      if (!existe && med2.nom) {
        medicamentsFusionnes.push(med2);
      }
    }

    return medicamentsFusionnes;
  }

  /**
   * Vérifier si une analyse est vide - MODE BRUT PUR
   */
  private estAnalyseVide(analyse: any): boolean {
    // MODE BRUT PUR : Seul le champ resumeCas compte
    return !analyse.resumeCas || analyse.resumeCas.trim().length === 0;
  }

  /**
   * Créer une analyse avec contenu brut de l'IA (fallback ultime) - MODE BRUT PUR
   */
  private creerAnalyseAvecContenuBrut(resultatIA: string): AnalyseIA {
    this.logger.debug(
      `Création d'une analyse avec contenu brut IA complet - MODE BRUT PUR`,
    );

    return {
      // MODE BRUT PUR : SEUL CHAMP NÉCESSAIRE
      resumeCas: resultatIA,
      reponseComplete: resultatIA,

      // Métadonnées techniques minimales
      versionAlgorithme: '2.0-BRUT-PUR-FALLBACK',
      dateAnalyse: new Date(),
      scoreConfiance: 100,
      tempsAnalyse: 0,

      // Limitations optionnelles
      limitations: {
        qualiteDonnees: 'EXCELLENTE',
        facteursBiais: ['Parser désactivé - Contenu brut préservé à 100%'],
        recommandationsIA: [
          'Affichage direct de la réponse IA sans transformation ni parsing',
        ],
      },
    };
  }

  /**
   * Créer une analyse avec structure complète en cas d'erreur
   */
  private creerAnalyseAvecStructureComplete(resultatIA: string): AnalyseIA {
    this.logger.debug(
      `Création d'une analyse avec structure complète - fallback`,
    );

    return {
      // Résumé du cas
      resumeCas: resultatIA,

      // Réponse brute de l'IA (pas de parsing structuré)

      // Métadonnées techniques
      versionAlgorithme: '2.0-BRUT-SIMPLE',
      dateAnalyse: new Date(),
      scoreConfiance: 100,
      tempsAnalyse: 0,
    };
  }
}
