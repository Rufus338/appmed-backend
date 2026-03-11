// src/seeds/subscription-plans.ts
// Seed pour créer les plans de souscription par défaut
// Dépendances: TypeORM, entités User et Subscription
// Comment tester: npm run seed + vérification des plans créés

import { DataSource } from 'typeorm';
import { User } from '../user/user.entity';
import {
  Subscription,
  PlanType,
  SubscriptionStatus,
} from '../subscription/subscription.entity';

export async function seedSubscriptionPlans(
  dataSource: DataSource,
): Promise<void> {
  const subscriptionRepo = dataSource.getRepository(Subscription);
  const userRepo = dataSource.getRepository(User);

  console.log('🌱 Seeding subscription plans...');

  // Vérifier si des abonnements existent déjà
  const existingCount = await subscriptionRepo.count();
  if (existingCount > 0) {
    console.log(`ℹ️  ${existingCount} abonnements existent déjà, skip du seed`);
    return;
  }

  // Récupérer tous les utilisateurs sans abonnement
  const users = await userRepo.find({
    where: {},
    take: 100, // Limiter pour éviter les gros volumes
  });

  if (users.length === 0) {
    console.log('⚠️  Aucun utilisateur trouvé pour créer des abonnements');
    return;
  }

  const now = new Date();
  const nextMonth = new Date(now);
  nextMonth.setMonth(nextMonth.getMonth() + 1);

  // Créer des abonnements de test avec différents plans
  const subscriptionsToCreate = [];

  // 70% des utilisateurs sur FREE
  const freeUsersCount = Math.floor(users.length * 0.7);
  for (let i = 0; i < freeUsersCount; i++) {
    const user = users[i];
    if (!user) continue;
    subscriptionsToCreate.push({
      userId: user.id,
      planType: PlanType.FREE,
      status: SubscriptionStatus.ACTIVE,
      maxStaff: 3,
      maxPatients: 20,
      maxMonthlyConsultations: 40,
      maxActiveHospitalizations: 10,
      maxMonthlySurgeries: 10,
      hasIAFeatures: false,
      hasAdvancedReports: false,
      hasMultiDepartment: false,
      hasApiAccess: false,
      hasScheduleAccess: false,
      monthlyPriceCents: 0,
      currency: 'USD',
      currentPeriodStart: now,
      currentPeriodEnd: nextMonth,
    });
  }

  // 20% sur STARTER
  const starterUsersCount = Math.floor(users.length * 0.2);
  for (let i = freeUsersCount; i < freeUsersCount + starterUsersCount; i++) {
    const user = users[i];
    if (!user) continue;
    subscriptionsToCreate.push({
      userId: user.id,
      planType: PlanType.STARTER,
      status: SubscriptionStatus.ACTIVE,
      maxStaff: 10,
      maxPatients: 100,
      maxMonthlyConsultations: 400,
      maxActiveHospitalizations: 100,
      maxMonthlySurgeries: 50,
      hasIAFeatures: false,
      hasAdvancedReports: true,
      hasMultiDepartment: false,
      hasApiAccess: false,
      hasScheduleAccess: false,
      monthlyPriceCents: 2900,
      currency: 'USD',
      currentPeriodStart: now,
      currentPeriodEnd: nextMonth,
    });
  }

  // 8% sur PROFESSIONAL
  const proUsersCount = Math.floor(users.length * 0.08);
  for (
    let i = freeUsersCount + starterUsersCount;
    i < freeUsersCount + starterUsersCount + proUsersCount;
    i++
  ) {
    const user = users[i];
    if (!user) continue;
    subscriptionsToCreate.push({
      userId: user.id,
      planType: PlanType.PROFESSIONAL,
      status: SubscriptionStatus.ACTIVE,
      maxStaff: 70,
      maxPatients: 300,
      maxMonthlyConsultations: 1000,
      maxActiveHospitalizations: 300,
      maxMonthlySurgeries: 200,
      hasIAFeatures: true,
      hasAdvancedReports: true,
      hasMultiDepartment: true,
      hasApiAccess: false,
      hasScheduleAccess: true,
      monthlyPriceCents: 5900,
      currency: 'USD',
      currentPeriodStart: now,
      currentPeriodEnd: nextMonth,
    });
  }

  // 2% sur ENTERPRISE
  const enterpriseUsersCount =
    users.length - freeUsersCount - starterUsersCount - proUsersCount;
  for (
    let i = freeUsersCount + starterUsersCount + proUsersCount;
    i < users.length;
    i++
  ) {
    const user = users[i];
    if (!user) continue;
    subscriptionsToCreate.push({
      userId: user.id,
      planType: PlanType.ENTERPRISE,
      status: SubscriptionStatus.ACTIVE,
      maxStaff: -1,
      maxPatients: -1,
      maxMonthlyConsultations: -1,
      maxActiveHospitalizations: -1,
      maxMonthlySurgeries: -1,
      hasIAFeatures: true,
      hasAdvancedReports: true,
      hasMultiDepartment: true,
      hasApiAccess: true,
      hasScheduleAccess: true,
      monthlyPriceCents: 9900,
      currency: 'USD',
      currentPeriodStart: now,
      currentPeriodEnd: nextMonth,
    });
  }

  // Insérer en batch
  if (subscriptionsToCreate.length > 0) {
    await subscriptionRepo.save(subscriptionsToCreate);
    console.log(`✅ ${subscriptionsToCreate.length} abonnements créés:`);
    console.log(`   - FREE: ${freeUsersCount}`);
    console.log(`   - STARTER: ${starterUsersCount}`);
    console.log(`   - PROFESSIONAL: ${proUsersCount}`);
    console.log(`   - ENTERPRISE: ${enterpriseUsersCount}`);
  }

  console.log('🎉 Seed des plans de souscription terminé');
}

// Export pour utilisation standalone
export default seedSubscriptionPlans;
