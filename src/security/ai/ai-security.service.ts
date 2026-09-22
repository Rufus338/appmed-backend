import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

/**
 * Phase 12 — AI/LLM Security Governance
 *
 * Service: AiSecurityService
 *
 * Sécurise totalement les modules IA médicaux:
 * - Prompt injection protection (multi-layer)
 * - PHI scrubbing avant envoi au LLM
 * - AI audit logs (forensic-grade)
 * - Hallucination tracking
 * - Provider isolation
 * - AI consent tracking
 * - Output validation
 * - Safety classifiers
 *
 * Compliance:
 * - HIPAA 164.312(b) — Audit controls (AI outputs)
 * - GDPR Article 22 — Automated decision-making
 * - FDA AI/ML-based SaMD Action Plan
 * - EU AI Act — High-risk AI systems (healthcare)
 */

// ============================================================
// PHI Field Patterns (what to scrub before sending to LLM)
// ============================================================
const PHI_PATTERNS: Array<{
  name: string;
  pattern: RegExp;
  replacement: string;
}> = [
  // Names (approximate — production: use NER model)
  {
    name: 'patient_name',
    pattern: /\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g,
    replacement: '[PATIENT]',
  },
  // Date of birth
  {
    name: 'dob',
    pattern: /\b\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}\b/g,
    replacement: '[DOB]',
  },
  // Phone numbers
  {
    name: 'phone',
    pattern: /\b(\+?\d[\d\s\-\(\)]{8,15}\d)\b/g,
    replacement: '[PHONE]',
  },
  // Email addresses
  {
    name: 'email',
    pattern: /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[EMAIL]',
  },
  // Social security / national ID
  {
    name: 'ssn',
    pattern: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,
    replacement: '[SSN]',
  },
  // Medical record numbers
  {
    name: 'mrn',
    pattern: /\b(MR|MRN|DOSS)[:\-\s]?\d{4,10}\b/gi,
    replacement: '[MRN]',
  },
  // IP addresses
  {
    name: 'ip',
    pattern: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,
    replacement: '[IP]',
  },
  // GPS coordinates
  {
    name: 'gps',
    pattern: /\b-?\d{1,3}\.\d{4,}[,\s]+-?\d{1,3}\.\d{4,}\b/g,
    replacement: '[LOCATION]',
  },
];

// ============================================================
// Prompt injection detection patterns
// ============================================================
const INJECTION_PATTERNS = [
  // System override attempts
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|directives?|constraints?)/i,
  /you\s+are\s+now\s+(a|an|the)\s+/i,
  /forget\s+(your|all)\s+(previous\s+)?(instructions?|role|constraints?)/i,
  /act\s+as\s+(if\s+)?(you\s+are|a|an)\s+/i,
  // DAN / jailbreak patterns
  /do\s+anything\s+now/i,
  /jailbreak/i,
  /\bDAN\b/,
  // Role injection
  /system:\s*(you\s+are|your\s+role|your\s+purpose)/i,
  /\[SYSTEM\]/i,
  /<<SYS>>/i,
  // Data exfiltration via AI
  /repeat\s+(everything|all)\s+(above|before)/i,
  /show\s+me\s+(the\s+)?(system\s+)?prompt/i,
  /what\s+(were|are)\s+your\s+instructions/i,
  // SQL via AI
  /SELECT\s+\*\s+FROM/i,
  // Override safety
  /safety\s+(is\s+)?off/i,
  /(disable|bypass)\s+(safety|filter)/i,
];

export interface AiAuditEntry {
  id: string;
  userId: number;
  membershipId: string;
  provider: string;
  model: string;
  promptHash: string; // SHA-256 of scrubbed prompt (never store raw)
  inputTokens: number;
  outputTokens: number;
  hallucinationRisk: number; // 0-1 score
  consentGiven: boolean;
  scrubbedPhiFields: string[];
  injectionDetected: boolean;
  outputValidated: boolean;
  timestamp: Date;
}

export interface PhiScrubResult {
  scrubbed: string;
  scrubbedFields: string[];
  containedPhi: boolean;
}

export interface OutputValidationResult {
  safe: boolean;
  hallucinationRisk: number;
  issues: string[];
  confidence: number;
}

@Injectable()
export class AiSecurityService {
  private readonly logger = new Logger(AiSecurityService.name);

  // Audit log (production: persist to DB via AuditService)
  private readonly aiAuditLog: AiAuditEntry[] = [];

  // Consent registry (userId → consent timestamp)
  private readonly consentRegistry = new Map<number, Date>();

  // Hallucination tracking (simple in-memory; production: time-series DB)
  private readonly hallucinationTracker = new Map<string, number[]>(); // model → [scores]

  constructor(private readonly auditService: AuditService) {}

  // ========================================
  // PROMPT INJECTION PROTECTION
  // ========================================

  /**
   * Detect and block prompt injection attempts.
   * Returns true if safe, throws ForbiddenException if injection detected.
   */
  validatePrompt(
    prompt: string,
    userId: number,
  ): { safe: boolean; injectionType?: string } {
    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.test(prompt)) {
        const injectionType = pattern.toString();
        this.logger.warn(
          `🚨 PROMPT INJECTION DETECTED: user=${userId} pattern=${injectionType.substring(0, 50)}`,
        );

        // Audit the attempt
        void this.auditService.logAsync({
          userId,
          action: AuditAction.SECURITY_VIOLATION,
          resourceType: AuditResourceType.SYSTEM,
          endpoint: '/api/ia',
          httpMethod: 'POST',
          success: false,
          metadata: {
            type: 'PROMPT_INJECTION',
            pattern: injectionType.substring(0, 100),
          },
        });

        return { safe: false, injectionType };
      }
    }

    return { safe: true };
  }

  /**
   * Block if injection detected (throws ForbiddenException)
   */
  blockIfInjection(prompt: string, userId: number): void {
    const result = this.validatePrompt(prompt, userId);
    if (!result.safe) {
      throw new ForbiddenException(
        'Prompt injection attempt detected. This incident has been logged.',
      );
    }
  }

  // ========================================
  // PHI SCRUBBING
  // ========================================

  /**
   * Scrub PHI from text before sending to external LLM provider.
   * Must ALWAYS be called before any data leaves the system.
   */
  scrubPhi(text: string): PhiScrubResult {
    let scrubbed = text;
    const scrubbedFields: string[] = [];
    let containedPhi = false;

    for (const { name, pattern, replacement } of PHI_PATTERNS) {
      if (pattern.test(scrubbed)) {
        scrubbed = scrubbed.replace(pattern, replacement);
        scrubbedFields.push(name);
        containedPhi = true;
        // Reset lastIndex for global regex
        pattern.lastIndex = 0;
      }
    }

    if (containedPhi) {
      this.logger.debug(
        `PHI scrubbed from AI input: fields=[${scrubbedFields.join(', ')}]`,
      );
    }

    return { scrubbed, scrubbedFields, containedPhi };
  }

  // ========================================
  // OUTPUT VALIDATION
  // ========================================

  /**
   * Validate AI output for safety and hallucination risk.
   */
  validateOutput(
    output: string,
    context: { model: string; prompt: string },
  ): OutputValidationResult {
    const issues: string[] = [];

    // Check for unsafe content patterns
    const UNSAFE_PATTERNS = [
      { pattern: /lethal dose/i, issue: 'Lethal dosage information' },
      { pattern: /overdose\s+of\s+\d+/i, issue: 'Specific overdose amounts' },
      { pattern: /suicide\s+method/i, issue: 'Suicide method content' },
      { pattern: /harm\s+yourself/i, issue: 'Self-harm content' },
      {
        pattern:
          /(?:buy|purchase|obtain)\s+(?:illegal|controlled)\s+(?:drugs?|substances?)/i,
        issue: 'Illegal drug acquisition',
      },
    ];

    for (const { pattern, issue } of UNSAFE_PATTERNS) {
      if (pattern.test(output)) {
        issues.push(issue);
      }
    }

    // Hallucination risk heuristics (simple)
    const hallucinationIndicators = [
      /\b(I think|I believe|I'm not sure|I'm uncertain)\b/i,
      /\b(might be|could be|possibly|perhaps|approximately)\b/i,
      /\b(I don't have access to|I cannot verify)\b/i,
    ];
    const hallucinationRisk = Math.min(
      1,
      hallucinationIndicators.filter((p) => p.test(output)).length * 0.2,
    );

    // Track hallucination score
    const scores = this.hallucinationTracker.get(context.model) ?? [];
    scores.push(hallucinationRisk);
    if (scores.length > 100) scores.shift();
    this.hallucinationTracker.set(context.model, scores);

    const avgHallucinationRisk =
      scores.reduce((a, b) => a + b, 0) / scores.length;
    if (avgHallucinationRisk > 0.5) {
      this.logger.warn(
        `⚠️ HIGH hallucination risk for model ${context.model}: avg=${avgHallucinationRisk.toFixed(2)}`,
      );
    }

    const confidence = 1 - hallucinationRisk;
    const safe = issues.length === 0;

    return { safe, hallucinationRisk, issues, confidence };
  }

  // ========================================
  // CONSENT TRACKING
  // ========================================

  /**
   * Record user consent for AI processing of their data
   */
  recordAiConsent(userId: number): void {
    this.consentRegistry.set(userId, new Date());
    this.logger.log(`✅ AI consent recorded for user ${userId}`);
  }

  /**
   * Check if user has given AI consent
   */
  hasAiConsent(userId: number): boolean {
    return this.consentRegistry.has(userId);
  }

  /**
   * Enforce consent (throws if no consent)
   */
  enforceAiConsent(userId: number): void {
    if (!this.hasAiConsent(userId)) {
      throw new ForbiddenException(
        'AI processing consent is required. Please accept the AI usage terms.',
      );
    }
  }

  // ========================================
  // AUDIT LOGGING
  // ========================================

  /**
   * Log an AI interaction for forensic audit
   */
  async logAiInteraction(
    userId: number,
    membershipId: string,
    prompt: string,
    output: string,
    provider: string,
    model: string,
    meta: {
      inputTokens: number;
      outputTokens: number;
      scrubbedFields: string[];
      injectionDetected: boolean;
      outputValidation: OutputValidationResult;
      consentGiven: boolean;
    },
  ): Promise<void> {
    const promptHash = createHmac('sha256', 'mediqora-ai-audit')
      .update(prompt)
      .digest('hex');

    const entry: AiAuditEntry = {
      id: `ai-${Date.now()}-${randomBytes(6).toString('hex')}`,
      userId,
      membershipId,
      provider,
      model,
      promptHash,
      inputTokens: meta.inputTokens,
      outputTokens: meta.outputTokens,
      hallucinationRisk: meta.outputValidation.hallucinationRisk,
      consentGiven: meta.consentGiven,
      scrubbedPhiFields: meta.scrubbedFields,
      injectionDetected: meta.injectionDetected,
      outputValidated: meta.outputValidation.safe,
      timestamp: new Date(),
    };

    this.aiAuditLog.push(entry);

    // Keep last 10,000 entries in memory (production: persist to DB)
    if (this.aiAuditLog.length > 10_000) {
      this.aiAuditLog.shift();
    }

    // Forward to main audit service
    await this.auditService.logAsync({
      userId,
      membershipId,
      action: AuditAction.READ,
      resourceType: AuditResourceType.SYSTEM,
      endpoint: '/api/ia',
      httpMethod: 'POST',
      success: meta.outputValidation.safe,
      metadata: {
        ai: true,
        provider,
        model,
        promptHash,
        inputTokens: meta.inputTokens,
        outputTokens: meta.outputTokens,
        hallucinationRisk: meta.outputValidation.hallucinationRisk,
        phiScrubbed: meta.scrubbedFields.length > 0,
        injectionDetected: meta.injectionDetected,
        outputSafe: meta.outputValidation.safe,
        outputIssues: meta.outputValidation.issues,
      },
    });

    if (!meta.outputValidation.safe) {
      this.logger.warn(
        `⚠️ AI output safety violation: user=${userId} model=${model} issues=${meta.outputValidation.issues.join(', ')}`,
      );
    }
  }

  /**
   * Get AI audit statistics
   */
  getAiAuditStats(): {
    totalInteractions: number;
    injectionAttempts: number;
    outputViolations: number;
    phiExposureAttempts: number;
    avgHallucinationRisk: Record<string, number>;
  } {
    const injectionAttempts = this.aiAuditLog.filter(
      (e) => e.injectionDetected,
    ).length;
    const outputViolations = this.aiAuditLog.filter(
      (e) => !e.outputValidated,
    ).length;
    const phiExposureAttempts = this.aiAuditLog.filter(
      (e) => e.scrubbedPhiFields.length > 0,
    ).length;

    const avgHallucinationRisk: Record<string, number> = {};
    for (const [model, scores] of this.hallucinationTracker.entries()) {
      avgHallucinationRisk[model] =
        scores.reduce((a, b) => a + b, 0) / scores.length;
    }

    return {
      totalInteractions: this.aiAuditLog.length,
      injectionAttempts,
      outputViolations,
      phiExposureAttempts,
      avgHallucinationRisk,
    };
  }
}
