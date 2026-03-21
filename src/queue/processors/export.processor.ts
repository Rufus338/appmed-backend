import { Process, Processor } from '@nestjs/bull';
import { Logger, Injectable } from '@nestjs/common';
import { Job } from 'bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import PDFDocument from 'pdfkit';
import { parse as json2csv } from 'json2csv';
import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

import { Consultation } from '../../consultation/consultation.entity';
import { Patient } from '../../patient/patient.entity';
import { Examen } from '../../examens/examens.entity';
import { DossierMedical } from '../../dossier-medical/dossier-medical.entity';
import { EmailService } from '../../email/email.service';
import { ExportJobData } from '../queue.service';

@Processor('export')
@Injectable()
export class ExportProcessor {
  private readonly logger = new Logger(ExportProcessor.name);
  private readonly exportDir = path.join(process.cwd(), 'exports');

  constructor(
    @InjectRepository(Consultation)
    private consultationRepo: Repository<Consultation>,
    @InjectRepository(Patient)
    private patientRepo: Repository<Patient>,
    @InjectRepository(Examen)
    private examenRepo: Repository<Examen>,
    @InjectRepository(DossierMedical)
    private dossierRepo: Repository<DossierMedical>,
    private emailService: EmailService,
  ) {
    // Créer le dossier d'export s'il n'existe pas
    this.ensureExportDir();
  }

  @Process('process-export')
  async handleExport(job: Job<ExportJobData>) {
    const { type, entity, userId, filters, email } = job.data;

    try {
      this.logger.log(`Processing export job ${job.id}: ${entity} to ${type}`);

      // Mettre à jour la progression
      await job.progress(10);

      // Récupérer les données selon l'entité
      const data = await this.fetchData(entity, userId, filters);
      await job.progress(40);

      // Générer le fichier
      const filePath = await this.generateFile(type, entity, data);
      await job.progress(80);

      // Si un email est fourni, envoyer le fichier
      if (email) {
        await this.sendExportByEmail(email, filePath, entity, type);
      }

      await job.progress(100);

      return {
        success: true,
        filePath,
        recordsExported: data.length,
      };
    } catch (error) {
      this.logger.error(`Export job ${job.id} failed:`, error);
      throw error;
    }
  }

  /**
   * Récupère les données à exporter selon l'entité
   */
  private async fetchData(
    entity: string,
    userId: number,
    filters?: Record<string, any>,
  ): Promise<any[]> {
    const qb = this.getQueryBuilder(entity, userId);

    // Appliquer les filtres
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          qb.andWhere(`${qb.alias}.${key} = :${key}`, { [key]: value });
        }
      });
    }

    return qb.getMany();
  }

  /**
   * Génère le fichier d'export
   */
  private async generateFile(
    type: 'pdf' | 'csv',
    entity: string,
    data: any[],
  ): Promise<string> {
    const filename = `${entity}_${new Date().toISOString().split('T')[0]}_${uuidv4()}.${type}`;
    const filePath = path.join(this.exportDir, filename);

    if (type === 'csv') {
      await this.generateCSV(filePath, data, entity);
    } else {
      await this.generatePDF(filePath, data, entity);
    }

    return filePath;
  }

  /**
   * Génère un fichier CSV
   */
  private async generateCSV(
    filePath: string,
    data: any[],
    entity: string,
  ): Promise<void> {
    const fields = this.getFieldsForEntity(entity);
    const csv = json2csv(data, { fields });
    await fs.writeFile(filePath, csv, 'utf-8');
  }

  /**
   * Génère un fichier PDF avec mise en forme améliorée
   */
  private async generatePDF(
    filePath: string,
    data: any[],
    entity: string,
  ): Promise<void> {
    const doc = new PDFDocument({
      margin: 50,
      size: 'A4',
      info: {
        Title: `Export ${entity}`,
        Author: 'MediQora',
        Subject: `Export de données ${entity}`,
        CreationDate: new Date(),
      },
    });

    const stream = doc.pipe(fsSync.createWriteStream(filePath));

    // En-tête
    doc.fontSize(20).text(`Export ${entity}`, { align: 'center' }).moveDown();

    doc
      .fontSize(12)
      .text(`Date: ${new Date().toLocaleDateString('fr-FR')}`, {
        align: 'right',
      })
      .text(`Nombre d'enregistrements: ${data.length}`, { align: 'right' })
      .moveDown(2);

    // Contenu
    const fields = this.getFieldsForEntity(entity);

    data.forEach((record, index) => {
      if (index > 0 && index % 3 === 0) {
        doc.addPage();
      }

      doc
        .fontSize(14)
        .fillColor('#2c3e50')
        .text(`${entity} #${record.id || index + 1}`, { underline: true })
        .fillColor('black')
        .moveDown(0.5);

      fields.forEach((field) => {
        const value = this.getNestedValue(record, field);
        doc
          .fontSize(10)
          .text(`${this.formatFieldName(field)}: `, { continued: true })
          .font('Helvetica-Bold')
          .text(String(value || 'N/A'))
          .font('Helvetica');
      });

      doc.moveDown(1.5);
    });

    doc.end();

    return new Promise((resolve, reject) => {
      stream.on('finish', resolve);
      stream.on('error', reject);
    });
  }

  /**
   * Envoie le fichier exporté par email
   */
  private async sendExportByEmail(
    email: string,
    filePath: string,
    entity: string,
    type: string,
  ): Promise<void> {
    const filename = path.basename(filePath);
    const fileBuffer = await fs.readFile(filePath);

    try {
      // Appel générique compatible avec différentes implémentations EmailService
      const emailData = {
        to: email,
        subject: `Export ${entity} - ${new Date().toLocaleDateString('fr-FR')}`,
        text: `Votre export ${entity} en format ${type} est prêt. Fichier joint: ${filename}`,
        html: `
          <h2>Export ${entity} prêt</h2>
          <p>Votre export de données <strong>${entity}</strong> en format <strong>${type}</strong> est prêt.</p>
          <p>Fichier joint: <strong>${filename}</strong></p>
          <p>Date de génération: ${new Date().toLocaleString('fr-FR')}</p>
        `,
        attachments: [
          {
            filename,
            content: fileBuffer,
            contentType: type === 'pdf' ? 'application/pdf' : 'text/csv',
          },
        ],
      };

      // Essayer différentes méthodes selon l'implémentation
      if (typeof (this.emailService as any).send === 'function') {
        await (this.emailService as any).send(emailData);
      } else if (typeof (this.emailService as any).sendMail === 'function') {
        await (this.emailService as any).sendMail(emailData);
      } else if (typeof (this.emailService as any).sendEmail === 'function') {
        await (this.emailService as any).sendEmail(emailData);
      } else {
        this.logger.warn(
          `Email not sent - EmailService method not found. File saved at: ${filePath}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send export email: ${(error as Error).message}`,
      );
      // Ne pas faire échouer le job si l'email échoue
    }
  }

  /**
   * Récupère le QueryBuilder approprié selon l'entité
   */
  private getQueryBuilder(entity: string, userId: number) {
    switch (entity) {
      case 'consultation':
        return this.consultationRepo
          .createQueryBuilder('c')
          .leftJoinAndSelect('c.patient', 'patient')
          .where('c.userId = :userId', { userId });

      case 'patient':
        return this.patientRepo
          .createQueryBuilder('p')
          .where('p.userId = :userId AND p.isArchived = false', { userId });

      case 'examen':
        return this.examenRepo
          .createQueryBuilder('e')
          .leftJoinAndSelect('e.consultation', 'consultation')
          .leftJoinAndSelect('consultation.patient', 'patient')
          .where('patient.userId = :userId', { userId });

      case 'dossier':
        return this.dossierRepo
          .createQueryBuilder('d')
          .leftJoinAndSelect('d.patient', 'patient')
          .where('d.userId = :userId AND d.isArchived = false', { userId });

      default:
        throw new Error(`Entity ${entity} not supported for export`);
    }
  }

  /**
   * Récupère les champs à exporter selon l'entité
   */
  private getFieldsForEntity(entity: string): string[] {
    const fieldMap: Record<string, string[]> = {
      consultation: [
        'id',
        'patient.firstName',
        'patient.lastName',
        'departement',
        'nomMedecin',
        'plaintesPrincipales',
        'isValidated',
        'createdAt',
      ],
      patient: [
        'id',
        'firstName',
        'lastName',
        'dateOfBirth',
        'gender',
        'phone',
        'address',
        'allergies',
        'createdAt',
      ],
      examen: [
        'id',
        'type',
        'nature',
        'elementRecherche',
        'resultats',
        'isValidated',
        'consultation.id',
        'createdAt',
      ],
      dossier: [
        'id',
        'patient.firstName',
        'patient.lastName',
        'typeSource',
        'source',
        'resume',
        'createdAt',
      ],
    };

    return fieldMap[entity] || [];
  }

  /**
   * Récupère une valeur imbriquée d'un objet
   */
  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  /**
   * Formate le nom d'un champ pour l'affichage
   */
  private formatFieldName(field: string): string {
    const formatted = field
      .split('.')
      .pop()!
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (str) => str.toUpperCase());

    return formatted;
  }

  /**
   * S'assure que le dossier d'export existe
   */
  private async ensureExportDir(): Promise<void> {
    try {
      await fs.access(this.exportDir);
    } catch {
      await fs.mkdir(this.exportDir, { recursive: true });
    }
  }
}
