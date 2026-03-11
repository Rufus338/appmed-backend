import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class UploadService {
  private readonly uploadPath: string;
  private readonly baseUrl: string;

  constructor(private configService: ConfigService) {
    // Chemin de stockage des fichiers
    this.uploadPath = path.join(process.cwd(), 'uploads', 'profile-photos');
    
    // URL de base pour accéder aux fichiers
    const port = this.configService.get<number>('PORT', 3000);
    this.baseUrl = `http://localhost:${port}/uploads/profile-photos`;

    // Créer le dossier s'il n'existe pas
    if (!fs.existsSync(this.uploadPath)) {
      fs.mkdirSync(this.uploadPath, { recursive: true });
      console.log('📁 Dossier uploads/profile-photos créé');
    }
  }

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
   * Obtenir l'URL complète d'une photo
   */
  getPhotoUrl(filename: string): string {
    return `${this.baseUrl}/${filename}`;
  }

  /**
   * Supprimer une photo de profil
   */
  deletePhoto(photoUrl: string): void {
    try {
      // Extraire le nom du fichier de l'URL
      const filename = path.basename(photoUrl);
      const filePath = path.join(this.uploadPath, filename);

      // Supprimer le fichier s'il existe
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`🗑️  Photo supprimée: ${filename}`);
      }
    } catch (error) {
      console.error('Erreur lors de la suppression de la photo:', error);
      // Ne pas lancer d'erreur, car la suppression peut échouer silencieusement
    }
  }

  /**
   * Générer un nom de fichier unique
   */
  generateFilename(originalName: string): string {
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const extension = path.extname(originalName);
    return `profile-${timestamp}-${randomString}${extension}`;
  }
}



