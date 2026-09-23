import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { Express } from 'express';
import * as crypto from 'crypto';
import * as path from 'path';
import * as fs from 'fs/promises';
import sharp from 'sharp';
import { fromBuffer as fileTypeFromBuffer } from 'file-type';
import { promisify } from 'util';
import { exec } from 'child_process';

const execAsync = promisify(exec);

export interface FileValidationOptions {
  maxSize?: number;
  allowedMimeTypes?: string[];
  allowedExtensions?: string[];
  requireVirusScan?: boolean;
  sanitizeFilename?: boolean;
  generateThumbnail?: boolean;
}

interface ValidatedFile {
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  hash: string;
  path: string;
  thumbnailPath?: string;
}

@Injectable()
export class FileUploadService {
  private readonly logger = new Logger(FileUploadService.name);
  private readonly uploadDir = path.join(process.cwd(), 'uploads');
  private readonly tempDir = path.join(process.cwd(), 'temp');

  private readonly defaultOptions: FileValidationOptions = {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    allowedExtensions: [
      '.jpg',
      '.jpeg',
      '.png',
      '.gif',
      '.pdf',
      '.doc',
      '.docx',
    ],
    requireVirusScan: true,
    sanitizeFilename: true,
    generateThumbnail: true,
  };

  constructor() {
    this.ensureDirectories();
  }

  /**
   * Valide et traite un fichier uploadé
   */
  async validateAndProcessFile(
    file: Express.Multer.File,
    options: FileValidationOptions = {},
  ): Promise<ValidatedFile> {
    const opts = { ...this.defaultOptions, ...options };

    try {
      // 1. Vérification de la taille
      this.validateFileSize(file, opts.maxSize!);

      // 2. Détection du type MIME réel
      const realMimeType = await this.detectRealMimeType(file.buffer);

      // 3. Validation du type MIME
      this.validateMimeType(realMimeType, opts.allowedMimeTypes!);

      // 4. Validation de l'extension
      const extension = path.extname(file.originalname).toLowerCase();
      this.validateExtension(extension, opts.allowedExtensions!);

      // 5. Scan antivirus (si requis)
      if (opts.requireVirusScan) {
        await this.scanForViruses(file.buffer);
      }

      // 6. Génération du hash du fichier
      const fileHash = this.generateFileHash(file.buffer);

      // 7. Sanitization du nom de fichier
      const sanitizedFilename = opts.sanitizeFilename
        ? this.sanitizeFilename(file.originalname, fileHash)
        : file.originalname;

      // 8. Sauvegarde sécurisée du fichier
      const filePath = await this.saveFile(file.buffer, sanitizedFilename);

      // 9. Génération de thumbnail (si applicable)
      let thumbnailPath: string | undefined;
      if (opts.generateThumbnail && this.isImage(realMimeType)) {
        thumbnailPath = await this.generateThumbnail(filePath);
      }

      const result: any = {
        filename: sanitizedFilename,
        originalFilename: file.originalname,
        mimeType: realMimeType,
        size: file.size,
        hash: fileHash,
        path: filePath,
      };

      if (thumbnailPath) {
        result.thumbnailPath = thumbnailPath;
      }

      return result;
    } catch (error) {
      this.logger.error('File validation error:', error);
      throw error;
    }
  }

  /**
   * Valide la taille du fichier
   */
  private validateFileSize(file: Express.Multer.File, maxSize: number): void {
    if (file.size > maxSize) {
      throw new BadRequestException(
        `La taille du fichier (${(file.size / 1024 / 1024).toFixed(
          2,
        )}MB) dépasse la limite autorisée (${(maxSize / 1024 / 1024).toFixed(
          2,
        )}MB)`,
      );
    }
  }

  /**
   * Détecte le vrai type MIME du fichier
   */
  private async detectRealMimeType(buffer: Buffer): Promise<string> {
    const type = await fileTypeFromBuffer(buffer);

    if (!type) {
      throw new BadRequestException(
        'Impossible de déterminer le type du fichier',
      );
    }

    return type.mime;
  }

  /**
   * Valide le type MIME
   */
  private validateMimeType(mimeType: string, allowedTypes: string[]): void {
    if (!allowedTypes.includes(mimeType)) {
      throw new BadRequestException(
        `Type de fichier non autorisé: ${mimeType}. Types autorisés: ${allowedTypes.join(
          ', ',
        )}`,
      );
    }
  }

  /**
   * Valide l'extension du fichier
   */
  private validateExtension(
    extension: string,
    allowedExtensions: string[],
  ): void {
    if (!allowedExtensions.includes(extension)) {
      throw new BadRequestException(
        `Extension de fichier non autorisée: ${extension}. Extensions autorisées: ${allowedExtensions.join(
          ', ',
        )}`,
      );
    }
  }

  /**
   * Scan antivirus du fichier
   */
  private async scanForViruses(buffer: Buffer): Promise<void> {
    // Intégration avec ClamAV ou autre solution antivirus
    try {
      const tempFile = path.join(this.tempDir, `scan_${Date.now()}`);
      await fs.writeFile(tempFile, buffer);

      // Exemple avec ClamAV (nécessite l'installation de clamdscan)
      const { stdout, stderr } = await execAsync(
        `clamdscan --no-summary ${tempFile}`,
      );

      await fs.unlink(tempFile);

      if (stderr || stdout.includes('FOUND')) {
        throw new BadRequestException(
          'Fichier potentiellement dangereux détecté',
        );
      }
    } catch (error) {
      // Si ClamAV n'est pas disponible, log l'erreur mais continue
      this.logger.warn('Virus scan failed:', error);
    }
  }

  /**
   * Génère un hash SHA256 du fichier
   */
  private generateFileHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Sanitize le nom de fichier
   */
  private sanitizeFilename(originalName: string, hash: string): string {
    const extension = path.extname(originalName).toLowerCase();
    const baseName = path.basename(originalName, extension);

    // Remplacer les caractères dangereux
    const sanitized = baseName
      .replace(/[^a-z0-9_\-]/gi, '_')
      .replace(/_{2,}/g, '_')
      .substring(0, 50);

    // Ajouter un identifiant unique
    const timestamp = Date.now();
    const shortHash = hash.substring(0, 8);

    return `${sanitized}_${timestamp}_${shortHash}${extension}`;
  }

  /**
   * Sauvegarde le fichier de manière sécurisée
   */
  private async saveFile(buffer: Buffer, filename: string): Promise<string> {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const day = String(new Date().getDate()).padStart(2, '0');

    // Organisation par date pour éviter trop de fichiers dans un dossier
    const subDir = path.join(this.uploadDir, year.toString(), month, day);
    await fs.mkdir(subDir, { recursive: true });

    const filePath = path.join(subDir, filename);

    // ✅ SÉCURITÉ: Prévenir le path traversal
    const resolvedPath = path.resolve(filePath);
    const resolvedUploadDir = path.resolve(this.uploadDir);
    if (!resolvedPath.startsWith(resolvedUploadDir)) {
      throw new BadRequestException('Nom de fichier invalide (tentative de path traversal détectée)');
    }

    // Vérifier que le fichier n'existe pas déjà
    let fileExists = false;
    try {
      await fs.access(filePath);
      fileExists = true;
    } catch {
      // Le fichier n'existe pas, on peut continuer
    }

    if (fileExists) {
      throw new BadRequestException('Un fichier avec ce nom existe déjà');
    }

    await fs.writeFile(filePath, buffer);

    // Définir les permissions appropriées (lecture seule pour tous sauf le propriétaire)
    await fs.chmod(filePath, 0o644);

    return filePath;
  }

  /**
   * Vérifie si le fichier est une image
   */
  private isImage(mimeType: string): boolean {
    return mimeType.startsWith('image/');
  }

  /**
   * Génère une thumbnail pour les images
   */
  private async generateThumbnail(imagePath: string): Promise<string> {
    const thumbnailPath = imagePath.replace(/(\.[^.]+)$/, '_thumb$1');

    try {
      await sharp(imagePath)
        .resize(200, 200, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);

      return thumbnailPath;
    } catch (error) {
      this.logger.error('Thumbnail generation failed:', error);
      return '';
    }
  }

  /**
   * Supprime un fichier et ses dérivés de manière sécurisée
   */
  async deleteFile(filePath: string): Promise<void> {
    try {
      // ✅ SÉCURITÉ: Prévenir le path traversal
      const resolvedPath = path.resolve(filePath);
      const resolvedUploadDir = path.resolve(this.uploadDir);
      if (!resolvedPath.startsWith(resolvedUploadDir)) {
        throw new BadRequestException('Chemin de fichier invalide (tentative de path traversal détectée)');
      }

      // Supprimer le fichier principal
      await fs.unlink(filePath);

      // Supprimer la thumbnail si elle existe
      const thumbnailPath = filePath.replace(/(\.[^.]+)$/, '_thumb$1');
      try {
        await fs.unlink(thumbnailPath);
      } catch {
        // Pas de thumbnail, on ignore
      }

      this.logger.log(`File deleted: ${filePath}`);
    } catch (error) {
      this.logger.error(`Failed to delete file: ${filePath}`, error);
      throw new BadRequestException('Impossible de supprimer le fichier');
    }
  }

  /**
   * S'assure que les dossiers nécessaires existent
   */
  private async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.uploadDir, { recursive: true });
    await fs.mkdir(this.tempDir, { recursive: true });
  }

  /**
   * Récupère les métadonnées d'un fichier
   */
  async getFileMetadata(filePath: string): Promise<{
    size: number;
    created: Date;
    modified: Date;
    mimeType?: string;
  }> {
    const stats = await fs.stat(filePath);
    const buffer = await fs.readFile(filePath);
    const type = await fileTypeFromBuffer(buffer);

    const result: any = {
      size: stats.size,
      created: stats.birthtime,
      modified: stats.mtime,
    };

    if (type?.mime) {
      result.mimeType = type.mime;
    }

    return result;
  }
}
