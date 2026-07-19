import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OwnerControlController } from './owner-control.controller';
import { OwnerControlService } from './owner-control.service';
import { User } from '../../user/user.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { MembershipRole } from '../../staff/entities/membership-role.entity';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import { AuditLog } from '../../audit/audit.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { Patient } from '../../patient/patient.entity';
import { Examen } from '../../examens/examens.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { Hospitalization } from '../../hospitalization/hospitalization.entity';
import { ActeChirurgical } from '../../acte-chirurgical/acte-chirurgical.entity';
import { Facture } from '../../facturation/facture.entity';
import { Paiement } from '../../facturation/paiement.entity';
import { Subscription } from '../../subscription/subscription.entity';
import { SubscriptionIaQuota } from '../../subscription/subscription-ia-quota.entity';
import { SubscriptionPlan } from '../../subscription/subscription-plan.entity';
import { BusinessMetric } from '../../subscription/business-metric.entity';
import { QuotaUsage } from '../../quota/entities/quota-usage.entity';
import { QuotaModule } from '../../quota/quota.module';
import { SubscriptionModule } from '../../subscription/subscription.module';
import { EmailModule } from '../../email/email.module';
import { NotificationModule } from '../../notification/notification.module';

@Module({
  imports: [
    QuotaModule,
    SubscriptionModule,
    EmailModule,
    NotificationModule,
    TypeOrmModule.forFeature([
      User,
      Identity,
      StaffMembership,
      MembershipRole,
      AuthAccount,
      AuditLog,
      Consultation,
      Patient,
      Examen,
      Ordonnance,
      Hospitalization,
      ActeChirurgical,
      Facture,
      Paiement,
      Subscription,
      SubscriptionIaQuota,
      SubscriptionPlan,
      BusinessMetric,
      QuotaUsage,
    ]),
  ],
  controllers: [OwnerControlController],
  providers: [OwnerControlService],
  exports: [OwnerControlService],
})
export class OwnerControlModule {}
