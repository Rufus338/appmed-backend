import { Expose, Exclude, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole, LegalForm, StructureType, ApprovalStatus } from '../user.entity';
import {
  PlanType,
  SubscriptionBillingCycle,
  SubscriptionModulesEnabled,
  SubscriptionStatus,
} from '../../subscription/subscription.entity';

class UserSubscriptionModulesDto implements SubscriptionModulesEnabled {
  @ApiProperty() @Expose() readonly patients!: boolean;
  @ApiProperty() @Expose() readonly consultations!: boolean;
  @ApiProperty() @Expose() readonly hospitalizations!: boolean;
  @ApiProperty() @Expose() readonly ia_consultations!: boolean;
  @ApiProperty() @Expose() readonly ia_hospitalizations!: boolean;
}

class UserSubscriptionSummaryDto {
  @ApiProperty({ enum: PlanType }) @Expose() readonly plan!: PlanType;
  @ApiProperty({ enum: PlanType }) @Expose() readonly planType!: PlanType;
  @ApiProperty({ enum: SubscriptionStatus })
  @Expose()
  readonly status!: SubscriptionStatus;
  @ApiProperty({ enum: SubscriptionBillingCycle })
  @Expose()
  readonly billingCycle!: SubscriptionBillingCycle;
  @ApiProperty({ required: false, nullable: true })
  @Expose()
  readonly daysRemaining?: number | null;
  @ApiProperty({ required: false, nullable: true })
  @Expose()
  readonly currentPeriodStart?: Date | null;
  @ApiProperty({ required: false, nullable: true })
  @Expose()
  readonly currentPeriodEnd?: Date | null;
  @ApiProperty({ type: () => UserSubscriptionModulesDto })
  @Type(() => UserSubscriptionModulesDto)
  @Expose()
  readonly modulesEnabled!: UserSubscriptionModulesDto;
}

export class UserResponseDto {
  // ✅ UUID public pour masquer l'ID numérique
  @ApiProperty({
    description: 'Identifiant public unique (UUID)',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @Expose()
  readonly publicId!: string;

  // ✅ ID numérique masqué - NON EXPOSÉ dans les réponses API
  @Exclude() // ✅ Masquer complètement l'ID numérique
  readonly id?: number;
  @ApiProperty() @Expose() readonly username!: string;
  @ApiProperty() @Expose() readonly email!: string;
  @ApiProperty() @Expose() readonly country!: string;
  @ApiProperty() @Expose() readonly city!: string;
  @ApiProperty({ enum: UserRole }) @Expose() readonly role!: UserRole;
  @ApiProperty() @Expose() readonly emailVerified!: boolean;

  // ✅ NOUVEAU: Statut d'approbation de la structure
  @ApiProperty({ enum: ApprovalStatus, description: 'Statut d\'approbation (PENDING_APPROVAL, APPROVED, ou REJECTED)' })
  @Expose()
  readonly approvalStatus!: ApprovalStatus;

  // ✅ CHAMPS OBLIGATOIRES pour la structure de santé
  @ApiProperty() @Expose() readonly legalName!: string;
  @ApiProperty() @Expose() readonly registrationNumber!: string;
  @ApiProperty({ enum: StructureType })
  @Expose()
  readonly structureType!: StructureType;
  @ApiProperty({ enum: LegalForm }) @Expose() readonly legalForm!: LegalForm;
  @ApiProperty() @Expose() readonly address!: string;
  @ApiProperty() @Expose() readonly phone!: string;

  // ✅ CHAMPS FACULTATIFS pour la structure de santé
  @ApiProperty({ required: false }) @Expose() readonly licenseNumber?: string;
  @ApiProperty({ required: false }) @Expose() readonly taxId?: string;
  @ApiProperty({ required: false }) @Expose() readonly fax?: string;
  @ApiProperty({ required: false }) @Expose() readonly website?: string;
  @ApiProperty({ required: false }) @Expose() readonly specialties?: string;
  @ApiProperty({ required: false }) @Expose() readonly services?: string;
  @ApiProperty({ required: false }) @Expose() readonly capacity?: number;
  @ApiProperty({ required: false }) @Expose() readonly equipment?: string;

  // ✅ Informations du directeur médical
  @ApiProperty({ required: false }) @Expose() readonly directorName?: string;
  @ApiProperty({ required: false }) @Expose() readonly directorPhone?: string;
  @ApiProperty({ required: false }) @Expose() readonly directorEmail?: string;

  // ✅ Contact pour la facturation
  @ApiProperty({ required: false })
  @Expose()
  readonly billingContactName?: string;
  @ApiProperty({ required: false })
  @Expose()
  readonly billingContactEmail?: string;
  @ApiProperty({ required: false })
  @Expose()
  readonly billingContactPhone?: string;

  // ✅ Photo de profil
  @ApiProperty({ required: false }) @Expose() readonly profilePhoto?: string;

  // ✅ Champs de base
  @ApiProperty() @Expose() readonly createdAt!: Date;
  @ApiProperty() @Expose() readonly updatedAt!: Date;
  @ApiProperty() @Expose() readonly isActive!: boolean;

  // ✅ NOUVEAU: Informations d'approbation (pour admins)
  @ApiProperty({ required: false, nullable: true, description: 'Motif de rejet (si applicable)' })
  @Expose()
  readonly rejectionReason?: string | null;

  @ApiProperty({ required: false, nullable: true, description: 'Timestamp d\'approbation/rejet' })
  @Expose()
  readonly approvedAt?: Date | null;

  @ApiProperty({ type: () => UserSubscriptionSummaryDto, required: false })
  @Type(() => UserSubscriptionSummaryDto)
  @Expose()
  readonly subscription?: UserSubscriptionSummaryDto;
}
