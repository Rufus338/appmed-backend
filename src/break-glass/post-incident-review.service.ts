import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  BreakGlassPostIncidentReview,
  PostIncidentReviewStatus,
  PostIncidentOutcome,
} from './entities/break-glass-post-incident-review.entity';
import {
  BreakGlassSession,
  BreakGlassSessionStatus,
} from './entities/break-glass-session.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Service: PostIncidentReviewService
 *
 * Gère les revues post-incident obligatoires (48h) après toute session break-glass.
 * Garantit accountability médicale et compliance HIPAA.
 *
 * Compliance:
 * - HIPAA 164.308(a)(5)(ii)(C) — Log-in monitoring
 * - ISO 27001 A.16.1 — Incident management
 */

export interface CompleteReviewDto {
  reviewId: string;
  outcome: PostIncidentOutcome;
  clinicalSummary: string;
  outcomeJustification: string;
  correctiveActions?: string;
}

@Injectable()
export class PostIncidentReviewService {
  private readonly logger = new Logger(PostIncidentReviewService.name);

  constructor(
    @InjectRepository(BreakGlassPostIncidentReview)
    private readonly reviewRepository: Repository<BreakGlassPostIncidentReview>,
    @InjectRepository(BreakGlassSession)
    private readonly sessionRepository: Repository<BreakGlassSession>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Crée automatiquement une revue post-incident après fin de session
   */
  async createReviewForSession(
    session: BreakGlassSession,
  ): Promise<BreakGlassPostIncidentReview> {
    // Due dans 48h
    const reviewDueAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const review = this.reviewRepository.create({
      sessionId: session.id,
      status: PostIncidentReviewStatus.PENDING,
      reviewDueAt,
    });

    const saved = await this.reviewRepository.save(review);

    this.logger.log(
      `📋 Post-incident review created for session ${session.id} — due: ${reviewDueAt.toISOString()}`,
    );

    return saved;
  }

  /**
   * Complète une revue post-incident
   */
  async completeReview(
    reviewerMembershipId: string,
    dto: CompleteReviewDto,
  ): Promise<BreakGlassPostIncidentReview> {
    const review = await this.reviewRepository.findOne({
      where: { id: dto.reviewId },
      relations: ['session'],
    });

    if (!review) {
      throw new Error(`Post-incident review ${dto.reviewId} not found`);
    }

    if (review.status === PostIncidentReviewStatus.COMPLETED) {
      throw new Error('Review already completed');
    }

    review.status = PostIncidentReviewStatus.COMPLETED;
    review.reviewerMembershipId = reviewerMembershipId;
    review.reviewedAt = new Date();
    review.outcome = dto.outcome;
    review.clinicalSummary = dto.clinicalSummary;
    review.outcomeJustification = dto.outcomeJustification;
    review.correctiveActions = dto.correctiveActions;

    const saved = await this.reviewRepository.save(review);

    // Audit CRITICAL pour toute revue de break-glass
    await this.auditService.logAsync({
      membershipId: reviewerMembershipId,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.BREAK_GLASS_SESSION,
      resourceId: review.sessionId,
      endpoint: '/api/break-glass/reviews/complete',
      httpMethod: 'POST',
      success: true,
      metadata: {
        reviewId: review.id,
        outcome: dto.outcome,
        reviewedAt: saved.reviewedAt,
      },
    });

    // Alerte si outcome UNJUSTIFIED
    if (dto.outcome === PostIncidentOutcome.UNJUSTIFIED) {
      this.logger.warn(
        `🚨 BREAK-GLASS UNJUSTIFIED: session=${review.sessionId}, reviewer=${reviewerMembershipId}. Outcome: ${dto.outcomeJustification}`,
      );
    }

    this.logger.log(
      `✅ Post-incident review completed: ${review.id} — outcome: ${dto.outcome}`,
    );

    return saved;
  }

  /**
   * Récupère les revues en attente pour un structure
   */
  async getPendingReviews(
    structureUserId?: number,
  ): Promise<BreakGlassPostIncidentReview[]> {
    const qb = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.session', 'session')
      .where('review.status IN (:...statuses)', {
        statuses: [
          PostIncidentReviewStatus.PENDING,
          PostIncidentReviewStatus.OVERDUE,
        ],
      })
      .orderBy('review.reviewDueAt', 'ASC');

    return qb.getMany();
  }

  /**
   * Cron job: Marque les revues dépassées et escalade
   * Tourne toutes les 6 heures
   */
  @Cron(CronExpression.EVERY_6_HOURS)
  async markOverdueAndEscalate(): Promise<void> {
    const now = new Date();

    // Marquer comme OVERDUE (entre 48h et 72h)
    const overdueResult = await this.reviewRepository.update(
      {
        status: PostIncidentReviewStatus.PENDING,
        reviewDueAt: LessThan(now),
      },
      { status: PostIncidentReviewStatus.OVERDUE },
    );

    if (overdueResult.affected && overdueResult.affected > 0) {
      this.logger.warn(
        `⏰ ${overdueResult.affected} post-incident reviews marked OVERDUE`,
      );
    }

    // Escalader (> 72h sans revue)
    const escalateThreshold = new Date(Date.now() - 72 * 60 * 60 * 1000);
    const toEscalate = await this.reviewRepository.find({
      where: {
        status: PostIncidentReviewStatus.OVERDUE,
        reviewDueAt: LessThan(escalateThreshold),
        escalated: false,
      },
    });

    for (const review of toEscalate) {
      review.escalated = true;
      review.escalatedAt = now;
      review.escalationReason =
        'Revue post-incident non complétée dans les 72h — escalade automatique direction médicale';
      review.status = PostIncidentReviewStatus.ESCALATED;
      await this.reviewRepository.save(review);

      this.logger.error(
        `🚨 ESCALATED: post-incident review ${review.id} for session ${review.sessionId} — 72h without review`,
      );

      // TODO Phase 8: Envoyer notification direction médicale + SIEM event
    }
  }

  /**
   * Statistiques des revues post-incident
   */
  async getReviewStatistics(): Promise<{
    total: number;
    pending: number;
    overdue: number;
    escalated: number;
    completed: number;
    complianceRate: number;
  }> {
    const [total, pending, overdue, escalated, completed] = await Promise.all([
      this.reviewRepository.count(),
      this.reviewRepository.count({
        where: { status: PostIncidentReviewStatus.PENDING },
      }),
      this.reviewRepository.count({
        where: { status: PostIncidentReviewStatus.OVERDUE },
      }),
      this.reviewRepository.count({
        where: { status: PostIncidentReviewStatus.ESCALATED },
      }),
      this.reviewRepository.count({
        where: { status: PostIncidentReviewStatus.COMPLETED },
      }),
    ]);

    const complianceRate =
      total > 0 ? Math.round((completed / total) * 100) : 100;

    return { total, pending, overdue, escalated, completed, complianceRate };
  }
}
