/**
 * Script pour corriger les startDate invalides dans les StaffMembership
 * 
 * Usage: npm run ts-node src/scripts/fix-membership-startdates.ts
 */

import { StaffMembership, MembershipStatus } from '../staff/entities/staff-membership.entity';
import { AppDataSource } from '../data-source';

async function fixMembershipStartDates() {
  const connection = await AppDataSource.initialize();
  const membershipRepo = connection.getRepository(StaffMembership);

  try {
    // Trouver tous les memberships avec startDate dans le futur ou invalide
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const memberships = await membershipRepo.find({
      where: {
        status: MembershipStatus.ACTIVE,
      },
    });

    console.log(`📊 Trouvé ${memberships.length} memberships ACTIVE à vérifier...`);

    let fixedCount = 0;
    for (const membership of memberships) {
      const startDate = new Date(membership.startDate);
      startDate.setHours(0, 0, 0, 0);

      // Si startDate est dans le futur, la corriger
      if (startDate > today) {
        console.log(
          `⚠️ Membership ${membership.id} a startDate=${membership.startDate} (futur), correction...`,
        );
        membership.startDate = today;
        await membershipRepo.save(membership);
        fixedCount++;
        console.log(`✅ Membership ${membership.id} corrigé`);
      } else if (!membership.isCurrentlyActive()) {
        // Si le membership n'est pas actif mais devrait l'être, logger
        console.log(
          `⚠️ Membership ${membership.id} devrait être actif mais isCurrentlyActive() retourne false`,
        );
        console.log(
          `   Status: ${membership.status}, startDate: ${membership.startDate}, endDate: ${membership.endDate || 'null'}`,
        );
      }
    }

    console.log(`✅ ${fixedCount} memberships corrigés`);
  } catch (error) {
    console.error('❌ Erreur:', error);
    throw error;
  } finally {
    await connection.destroy();
  }
}

// Exécuter le script
fixMembershipStartDates()
  .then(() => {
    console.log('✅ Script terminé');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Erreur fatale:', error);
    process.exit(1);
  });
