import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Identity } from '../auth/entities/identity.entity';
import { User } from '../user/user.entity';
import { Examen } from '../examens/examens.entity';
import { CloudflareR2Service } from '../cloudflare-r2/cloudflare-r2.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class FileMigrationService {
  private readonly logger = new Logger(FileMigrationService.name);

  constructor(
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    private readonly r2Service: CloudflareR2Service,
  ) {}

  /**
   * Migrer toutes les photos de profil staff vers R2
   */
  async migrateStaffPhotos(): Promise<void> {
    this.logger.log('🚀 Début migration photos staff vers R2');

    const identities = await this.identityRepo.find({
      where: { photoUrl: path.join('uploads', 'staff-photos') + '%' },
    });

    let migrated = 0;
    let errors = 0;

    for (const identity of identities) {
      try {
        if (!identity.photoUrl) continue;

        const localPath = path.resolve(identity.photoUrl);
        if (!fs.existsSync(localPath)) {
          this.logger.warn(`Fichier introuvable: ${localPath}`);
          continue;
        }

        // Migrer vers R2
        const r2Url = await this.r2Service.migrateLocalFile(localPath, 'staff-photos');

        // Mettre à jour la base
        identity.photoUrl = r2Url;
        await this.identityRepo.save(identity);

        // Supprimer le fichier local
        fs.unlinkSync(localPath);

        migrated++;
        this.logger.log(`✅ Migré: ${identity.id} - ${r2Url}`);
      } catch (error) {
        this.logger.error(`❌ Erreur migration staff ${identity.id}:`, error);
        errors++;
      }
    }

    this.logger.log(`🏁 Migration staff terminée: ${migrated} migrés, ${errors} erreurs`);
  }

  /**
   * Migrer toutes les photos de profil utilisateur/structure vers R2
   */
  async migrateUserPhotos(): Promise<void> {
    this.logger.log('🚀 Début migration photos utilisateurs vers R2');

    const users = await this.userRepo.find({
      where: { profilePhoto: path.join('uploads', 'profile-photos') + '%' },
    });

    let migrated = 0;
    let errors = 0;

    for (const user of users) {
      try {
        if (!user.profilePhoto) continue;

        const localPath = path.resolve(user.profilePhoto);
        if (!fs.existsSync(localPath)) {
          this.logger.warn(`Fichier introuvable: ${localPath}`);
          continue;
        }

        // Migrer vers R2
        const r2Url = await this.r2Service.migrateLocalFile(localPath, 'profile-photos');

        // Mettre à jour la base
        user.profilePhoto = r2Url;
        await this.userRepo.save(user);

        // Supprimer le fichier local
        fs.unlinkSync(localPath);

        migrated++;
        this.logger.log(`✅ Migré: ${user.id} - ${r2Url}`);
      } catch (error) {
        this.logger.error(`❌ Erreur migration user ${user.id}:`, error);
        errors++;
      }
    }

    this.logger.log(`🏁 Migration users terminée: ${migrated} migrés, ${errors} erreurs`);
  }

  /**
   * Migrer tous les fichiers d'examens vers R2
   */
  async migrateExamenFiles(): Promise<void> {
    this.logger.log('🚀 Début migration fichiers examens vers R2');

    const examens = await this.examenRepo.find({
      where: { fichiersResultats: true }, // Où fichiersResultats n'est pas null/vide
    });

    let migrated = 0;
    let errors = 0;

    for (const examen of examens) {
      if (!examen.fichiersResultats) continue;

      for (let i = 0; i < examen.fichiersResultats.length; i++) {
        const fichier = examen.fichiersResultats[i];
        if (!fichier || !fichier.chemin) continue;

        try {
          // Vérifier si c'est déjà une URL R2
          if (fichier.chemin.includes('r2.cloudflarestorage.com')) continue;

          const localPath = path.resolve(fichier.chemin);
          if (!fs.existsSync(localPath)) {
            this.logger.warn(`Fichier introuvable: ${localPath}`);
            continue;
          }

          // Migrer vers R2
          const r2Url = await this.r2Service.migrateLocalFile(localPath, 'examens');

          // Mettre à jour le fichier
          fichier.chemin = r2Url;

          // Supprimer le fichier local
          fs.unlinkSync(localPath);

          migrated++;
          this.logger.log(`✅ Migré fichier examen ${examen.id}: ${r2Url}`);
        } catch (error) {
          this.logger.error(`❌ Erreur migration fichier examen ${examen.id}:`, error);
          errors++;
        }
      }

      // Sauvegarder l'examen mis à jour
      await this.examenRepo.save(examen);
    }

    this.logger.log(`🏁 Migration examens terminée: ${migrated} fichiers migrés, ${errors} erreurs`);
  }

  /**
   * Migration complète de tous les fichiers
   */
  async migrateAllFiles(): Promise<void> {
    this.logger.log('🚀 Début migration complète vers Cloudflare R2');

    await this.migrateStaffPhotos();
    await this.migrateUserPhotos();
    await this.migrateExamenFiles();

    this.logger.log('🏁 Migration complète terminée');
  }

  /**
   * Nettoyer les dossiers uploads locaux (après vérification)
   */
  async cleanupLocalUploads(): Promise<void> {
    this.logger.log('🧹 Nettoyage dossiers uploads locaux');

    const dirs = ['uploads/staff-photos', 'uploads/profile-photos', 'uploads/examens'];

    for (const dir of dirs) {
      try {
        const fullPath = path.resolve(dir);
        if (fs.existsSync(fullPath)) {
          // Vérifier si le dossier est vide
          const files = fs.readdirSync(fullPath);
          if (files.length === 0) {
            fs.rmdirSync(fullPath);
            this.logger.log(`🗑️ Dossier supprimé: ${dir}`);
          } else {
            this.logger.warn(`⚠️ Dossier non vide: ${dir} (${files.length} fichiers restants)`);
          }
        }
      } catch (error) {
        this.logger.error(`❌ Erreur nettoyage ${dir}:`, error);
      }
    }
  }
}