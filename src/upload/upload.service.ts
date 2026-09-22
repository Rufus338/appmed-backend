import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CloudflareR2Service } from '../cloudflare-r2/cloudflare-r2.service';
import { randomBytes } from 'crypto';
import * as path from 'path';

@Injectable()
export class UploadService {
  constructor(
    private configService: ConfigService,
    private r2Service: CloudflareR2Service,
  ) {}

  /**
   * Valider le fichier uploadé
   */
  validateFile(file: Express.Multer.File): void {
    // Taille maximale : 5 MB
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new BadRequestException('La taille du fichier ne doit pas dépasser 5 MB');
    }

    // Types MIME autorisés
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Seuls les fichiers JPEG, PNG et WebP sont autorisés');
    }
  }

  /**
   * Uploader une photo de profil vers R2
   */
  async uploadProfilePhoto(file: Express.Multer.File): Promise<string> {
    this.validateFile(file);
    return await this.r2Service.uploadFile(file, 'profile-photos');
  }

  /**
   * Obtenir l'URL complète d'une photo (maintenant depuis R2)
   * Cette méthode est gardée pour compatibilité mais retourne directement l'URL stockée
   */
  getPhotoUrl(filename: string): string {
    // L'URL est maintenant stockée directement en base, cette méthode est dépréciée
    return filename; // filename contient déjà l'URL complète R2
  }

  /**
   * Supprimer une photo de profil de R2
   */
  async deletePhoto(photoUrl: string): Promise<void> {
    if (photoUrl && photoUrl.includes('r2.cloudflarestorage.com')) {
      await this.r2Service.deleteFile(photoUrl);
    }
  }

  /**
   * Générer un nom de fichier unique (maintenant géré par R2Service)
   */
  generateFilename(originalName: string): string {
    const timestamp = Date.now();
    const randomString = randomBytes(8).toString('hex');
    const extension = path.extname(originalName);
    return `profile-${timestamp}-${randomString}${extension}`;
  }
}



