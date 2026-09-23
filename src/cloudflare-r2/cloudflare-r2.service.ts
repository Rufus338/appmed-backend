import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomBytes } from 'crypto';
import * as path from 'path';

@Injectable()
export class CloudflareR2Service {
  private readonly logger = new Logger(CloudflareR2Service.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;

  constructor(private configService: ConfigService) {
    // Configuration Cloudflare R2
    const accountId = this.configService.get<string>('CLOUDFLARE_ACCOUNT_ID');
    const accessKeyId = this.configService.get<string>('CLOUDFLARE_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('CLOUDFLARE_SECRET_ACCESS_KEY');

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error('Configuration Cloudflare R2 manquante. Vérifiez les variables d\'environnement.');
    }

    this.bucketName = this.configService.get<string>('CLOUDFLARE_R2_BUCKET_NAME', 'mediqora-files');
    
    // Utiliser l'URL personnalisée si disponible, sinon URL par défaut (accès privé)
    const customPublicUrl = this.configService.get<string>('CLOUDFLARE_R2_PUBLIC_URL');
    if (customPublicUrl) {
      this.publicUrl = customPublicUrl;
      this.logger.log(`✅ Utilisation de l'URL personnalisée Cloudflare R2: ${customPublicUrl}`);
    } else {
      this.publicUrl = `https://${accountId}.r2.cloudflarestorage.com/${this.bucketName}`;
      this.logger.warn(`⚠️ Attention: Aucune URL personnalisée configurée. Les fichiers ne seront pas publiquement accessibles.`);
    }

    this.s3Client = new S3Client({
      region: 'auto', // Cloudflare R2 utilise 'auto'
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  /**
   * Valider le fichier uploadé
   */
  validateFile(file: Express.Multer.File, maxSizeMB: number = 5): void {
    // Taille maximale
    const maxSize = maxSizeMB * 1024 * 1024;
    if (file.size > maxSize) {
      throw new BadRequestException(`La taille du fichier ne doit pas dépasser ${maxSizeMB} MB`);
    }

    // Types MIME autorisés
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Type de fichier non autorisé');
    }
  }

  /**
   * Uploader un fichier vers R2
   */
  async uploadFile(
    file: Express.Multer.File,
    folder: string,
    customFilename?: string
  ): Promise<string> {
    const filename = customFilename || this.generateFilename(file.originalname);
    const key = `${folder}/${filename}`;

    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        // Rendre public si nécessaire (sinon utiliser signed URLs)
        ACL: 'public-read',
      });

      await this.s3Client.send(command);

      // Retourner l'URL publique
      return `${this.publicUrl}/${key}`;
    } catch (error) {
      this.logger.error('Erreur upload R2:', error);
      throw new BadRequestException('Erreur lors de l\'upload du fichier');
    }
  }

  /**
   * Supprimer un fichier de R2
   */
  async deleteFile(fileUrl: string): Promise<void> {
    try {
      // Extraire la clé du fichier de l'URL
      const urlParts = fileUrl.split(`/${this.bucketName}/`);
      if (urlParts.length !== 2) {
        throw new Error('URL invalide');
      }
      const key = urlParts[1];

      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      this.logger.log(`🗑️ Fichier supprimé de R2: ${key}`);
    } catch (error) {
      this.logger.error('Erreur suppression R2:', error);
      // Ne pas lancer d'erreur pour éviter de casser le flux
    }
  }

  /**
   * Vérifier si un fichier existe
   */
  async fileExists(fileUrl: string): Promise<boolean> {
    try {
      const urlParts = fileUrl.split(`/${this.bucketName}/`);
      if (urlParts.length !== 2) return false;

      const key = urlParts[1];
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Générer une URL signée temporaire (si les fichiers ne sont pas publics)
   */
  async getSignedUrl(fileUrl: string, expiresIn: number = 3600): Promise<string> {
    try {
      const urlParts = fileUrl.split(`/${this.bucketName}/`);
      if (urlParts.length !== 2) {
        throw new Error('URL invalide');
      }
      const key = urlParts[1];

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      return await getSignedUrl(this.s3Client, command, { expiresIn });
    } catch (error) {
      this.logger.error('Erreur génération signed URL:', error);
      throw new BadRequestException('Erreur génération URL sécurisée');
    }
  }

  /**
   * Générer un nom de fichier unique
   */
  private generateFilename(originalName: string): string {
    const timestamp = Date.now();
    const randomString = randomBytes(8).toString('hex');
    const extension = path.extname(originalName);
    return `${timestamp}-${randomString}${extension}`;
  }

  /**
   * Migrer un fichier local vers R2
   */
  async migrateLocalFile(localPath: string, folder: string): Promise<string> {
    const fs = require('fs');
    if (!fs.existsSync(localPath)) {
      throw new BadRequestException('Fichier local introuvable');
    }

    const buffer = fs.readFileSync(localPath);
    const filename = path.basename(localPath);
    const key = `${folder}/${filename}`;

    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: buffer,
        ContentType: this.getContentType(filename),
        ACL: 'public-read',
      });

      await this.s3Client.send(command);
      return `${this.publicUrl}/${key}`;
    } catch (error) {
      this.logger.error('Erreur migration R2:', error);
      throw new BadRequestException('Erreur lors de la migration du fichier');
    }
  }

  /**
   * Déterminer le Content-Type basé sur l'extension
   */
  private getContentType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const types: { [key: string]: string } = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
      '.gif': 'image/gif',
    };
    return types[ext] || 'application/octet-stream';
  }
}