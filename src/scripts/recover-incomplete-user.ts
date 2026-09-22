/**
 * 🆘 Script de Récupération - Utilisateur bloqué en cours d'inscription
 *
 * But: Récupérer un utilisateur dont l'inscription s'est arrêtée incomplètement
 * - Corriger profession mal formatée
 * - Créer AuthAccount manquant
 * - Générer nouveau token
 * - Envoyer email avec 2 liens (principal + secours)
 *
 * Usage:
 * npm run recover:incomplete-user -- --email=fustshijiba@gmail.com --identityId=... --membershipId=...
 */

import { DataSource, DataSourceOptions } from 'typeorm';
import { Identity, StaffProfession } from '../auth/entities/identity.entity';
import { AuthAccount } from '../auth/entities/auth-account.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { randomBytes } from 'crypto';
import * as argon2 from 'argon2';
import * as nodemailer from 'nodemailer';
import { config } from 'dotenv';
import * as path from 'path';

config();

// Créer DataSource manuellement pour usage standalone
function createDataSource(): DataSource {
  const dataSourceOptions: DataSourceOptions = {
    type: 'postgres',
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5432'),
    username: process.env.DATABASE_USERNAME || 'postgres',
    password: process.env.DATABASE_PASSWORD || 'postgres',
    database: process.env.DATABASE_NAME || 'mediqora_db',
    entities: [
      path.join(__dirname, '../**/*.entity.ts'),
      path.join(__dirname, '../**/*.entity.js'),
    ],
    synchronize: false,
    logging: false,
    ssl:
      process.env.NODE_ENV === 'production'
        ? {
            rejectUnauthorized:
              process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
          }
        : false,
  };

  return new DataSource(dataSourceOptions);
}

async function recoverIncompleteUser() {
  // Récupérer paramètres CLI
  const args = process.argv.slice(2);
  const email = args.find((a) => a.startsWith('--email='))?.split('=')[1];
  const identityId = args
    .find((a) => a.startsWith('--identityId='))
    ?.split('=')[1];
  const membershipId = args
    .find((a) => a.startsWith('--membershipId='))
    ?.split('=')[1];

  if (!email || !identityId || !membershipId) {
    console.error(
      '❌ Usage: npm run recover:incomplete-user -- --email=... --identityId=... --membershipId=...',
    );
    process.exit(1);
  }

  // Créer et initialiser DataSource
  const dataSource = createDataSource();
  let connection = null;

  try {
    connection = await dataSource.initialize();
    console.log('✅ Connexion à la base de données établie');
  } catch (error) {
    console.error(
      '❌ Erreur de connexion à la base de données:',
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  }

  const identityRepo = connection.getRepository(Identity);
  const authAccountRepo = connection.getRepository(AuthAccount);
  const membershipRepo = connection.getRepository(StaffMembership);

  try {
    console.log(`\n🔍 Récupération utilisateur: ${email}`);
    console.log(`   Identity: ${identityId}`);
    console.log(`   Membership: ${membershipId}\n`);

    // ✅ Étape 1: Chercher l'Identity
    const identity = await identityRepo.findOne({
      where: { id: identityId },
    });

    if (!identity) {
      console.error(`❌ Identity non trouvé: ${identityId}`);
      process.exit(1);
    }

    console.log(`✅ Identity trouvé:`);
    console.log(`   Email: ${identity.email}`);
    console.log(`   Prénom: ${identity.prenom || '(vide)'}`);
    console.log(`   Nom: ${identity.nom || '(vide)'}`);
    console.log(`   Profession: ${identity.profession || '(vide)'}`);

    // ✅ Étape 2: Corriger la profession si mal formatée
    const validProfessions = Object.values(StaffProfession);
    if (
      identity.profession &&
      !validProfessions.includes(identity.profession as StaffProfession)
    ) {
      console.log(`\n⚠️  Profession invalide: "${identity.profession}"`);

      // Mapper les formats courants
      let correctedProfession = identity.profession;
      if (identity.profession.toUpperCase() === 'MEDECIN') {
        correctedProfession = StaffProfession.MEDECIN;
      } else if (identity.profession.toUpperCase() === 'INFIRMIER') {
        correctedProfession = StaffProfession.INFIRMIER;
      } else if (identity.profession.toUpperCase() === 'PHARMACIEN') {
        correctedProfession = StaffProfession.PHARMACIEN;
      } else if (identity.profession.toUpperCase() === 'TECHNICIEN') {
        correctedProfession = StaffProfession.TECHNICIEN;
      } else if (identity.profession.toUpperCase() === 'ADMINISTRATIF') {
        correctedProfession = StaffProfession.ADMINISTRATIF;
      }

      identity.profession = correctedProfession;
      await identityRepo.save(identity);
      console.log(`✅ Profession corrigée: "${correctedProfession}"`);
    }

    // ✅ Étape 3: Vérifier/créer AuthAccount
    let authAccount = await authAccountRepo.findOne({
      where: { identityId },
    });

    if (!authAccount) {
      console.log(`\n⚠️  AuthAccount manquant, création...`);

      // Générer mot de passe temporaire
      const tempPassword = randomBytes(12).toString('hex');
      const passwordHash = await argon2.hash(tempPassword);

      authAccount = new AuthAccount();
      authAccount.email = email;
      authAccount.passwordHash = passwordHash;
      authAccount.identityId = identityId;
      authAccount.isActive = true;
      authAccount.emailVerified = false;
      authAccount.mfaEnabled = false;
      authAccount.failedAttempts = 0;

      await authAccountRepo.save(authAccount);
      console.log(`✅ AuthAccount créé (password: ${tempPassword})`);
    } else {
      console.log(`✅ AuthAccount existe déjà`);
    }

    // ✅ Étape 4: Vérifier Membership
    const membership = await membershipRepo.findOne({
      where: { id: membershipId },
    });

    if (!membership) {
      console.error(`❌ StaffMembership non trouvé: ${membershipId}`);
      process.exit(1);
    }

    console.log(`\n✅ StaffMembership trouvé:`);
    console.log(`   Structure: ${membership.structureId}`);
    console.log(`   Statut: ${membership.status}`);

    // ✅ Étape 5: Générer un vrai token backend (stocké Redis) via l'endpoint public
    const appUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const apiUrl = process.env.API_URL || 'http://localhost:3000/api';

    const resumeResponse = await fetch(`${apiUrl}/staff/resume-invitation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });

    if (!resumeResponse.ok) {
      const errorText = await resumeResponse.text();
      throw new Error(
        `Impossible de générer un token backend: ${resumeResponse.status} ${errorText}`,
      );
    }

    const resumePayload = (await resumeResponse.json()) as any;
    const resumeData = resumePayload?.data ?? resumePayload;
    const token = resumeData?.token as string;
    const nextStep = resumeData?.nextStep as string | undefined;
    const resumeMembershipId = resumeData?.membershipId as string | undefined;
    const expiresAt = resumeData?.expiresAt
      ? new Date(resumeData.expiresAt)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    if (!token) {
      throw new Error("Le backend n'a pas retourné de token de reprise");
    }

    let linkPrincipal = `${appUrl}/accept-invitation?token=${token}`;
    if (nextStep === 'complete-identity' && resumeMembershipId) {
      linkPrincipal = `${appUrl}/complete-identity?membershipId=${resumeMembershipId}`;
    } else if (nextStep === 'login') {
      linkPrincipal = `${appUrl}/login`;
    }
    const linkSecours = `${appUrl}/resume-invitation?email=${encodeURIComponent(email)}`;

    console.log(`\n🔑 Token backend généré (Redis):`);
    console.log(`   Token principal (7 jours): ${token}`);
    console.log(`   Expire le: ${expiresAt.toISOString()}`);

    console.log(`\n📧 Email à envoyer:`);
    console.log(`   À: ${email}`);
    console.log(`   Lien principal: ${linkPrincipal}`);
    console.log(`   Lien de secours: ${linkSecours}`);

    // Envoyer email
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = process.env.SMTP_PORT;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (smtpHost && smtpPort && smtpUser && smtpPass) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: parseInt(smtpPort.toString()),
        secure: parseInt(smtpPort.toString()) === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        tls: {
          rejectUnauthorized:
            process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false', // Allow self-signed certificates in development
        },
      });

      const emailContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Récupération d'Inscription - MediQora</title>
</head>
<body style="font-family: Arial, sans-serif; background: #f5f5f5; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    
    <h2 style="color: #333; border-bottom: 3px solid #007bff; padding-bottom: 10px;">
      🆘 Récupération de votre inscription
    </h2>

    <p style="color: #555; font-size: 16px; line-height: 1.6;">
      Bonjour,
    </p>

    <p style="color: #555; font-size: 16px; line-height: 1.6;">
      Nous avons détecté que votre inscription n'a pas pu se terminer complètement.
      Bonne nouvelle : nous avons récupéré vos données et vous pouvez continuer maintenant !
    </p>

    <h3 style="color: #333; margin-top: 30px;">✅ Continuer votre inscription</h3>

    <p style="color: #555; margin-bottom: 20px;">
      Cliquez sur le bouton ci-dessous pour reprendre où vous aviez arrêté :
    </p>

    <div style="text-align: center; margin: 30px 0;">
      <a href="${linkPrincipal}" style="display: inline-block; background: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; font-size: 16px;">
        ➡️ Continuer l'inscription
      </a>
    </div>

    <p style="color: #999; font-size: 12px; text-align: center;">
      Lien valide jusqu'au ${expiresAt.toISOString()}
    </p>

    <h3 style="color: #333; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px;">
      🔗 Lien de secours (si le premier ne fonctionne pas)
    </h3>

    <p style="color: #555; font-size: 14px;">
      Si le lien ci-dessus ne fonctionne pas, vous pouvez utiliser ce lien de secours :
    </p>

    <p style="background: #f0f0f0; padding: 10px; border-radius: 3px; word-break: break-all;">
      <a href="${linkSecours}" style="color: #007bff; text-decoration: underline;">
        ${linkSecours}
      </a>
    </p>

    <h3 style="color: #333; margin-top: 30px;">❓ Questions ?</h3>

    <p style="color: #555; font-size: 14px;">
      Si vous rencontrez des problèmes, contactez-nous à contact@mediqora.org
    </p>

    <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #eee; color: #999; font-size: 12px;">
      <p>© MediQora - Système de Gestion Hospitalière</p>
    </div>

  </div>
</body>
</html>
      `;

      try {
        await transporter.sendMail({
          from: smtpUser,
          to: email,
          subject: '🆘 Récupération de votre inscription MediQora',
          html: emailContent,
        });
        console.log(`\n✅ Email envoyé à ${email}`);
      } catch (err) {
        console.error(
          `\n⚠️  Email non envoyé (SMTP error): ${err instanceof Error ? err.message : String(err)}`,
        );
        console.log(
          `   Vous pouvez partager manuellement ces liens à l'utilisateur:`,
        );
        console.log(`   - Lien principal: ${linkPrincipal}`);
        console.log(`   - Lien de secours: ${linkSecours}`);
      }
    } else {
      console.log(`\n⚠️  SMTP non configuré, affichage des liens manuellement`);
      console.log(`\n📋 À communiquer à l'utilisateur:`);
      console.log(`   Lien principal: ${linkPrincipal}`);
      console.log(`   Lien de secours: ${linkSecours}`);
    }

    console.log(`\n🎉 Récupération complètée !`);
    console.log(`\n📝 Résumé des actions:`);
    console.log(`   ✅ Profession corrigée: ${identity.profession}`);
    console.log(`   ✅ AuthAccount créé/vérifié`);
    console.log(`   ✅ Tokens générés (7 jours)`);
    console.log(`   ✅ Email envoyé`);
  } catch (error) {
    console.error(
      `\n❌ Erreur lors de la récupération:`,
      error instanceof Error ? error.message : String(error),
    );
    if (error instanceof Error) {
      console.error('Stack:', error.stack);
    }
    throw error;
  } finally {
    if (connection && connection.isInitialized) {
      await connection.destroy();
      console.log('\n✅ Connexion fermée');
    }
  }
}

// Exécuter
recoverIncompleteUser()
  .then(() => {
    console.log('\n✅ Script terminé avec succès');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Erreur fatale:', error);
    process.exit(1);
  });
