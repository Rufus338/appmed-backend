import { Process, Processor } from '@nestjs/bull';
import { Logger, Injectable } from '@nestjs/common';
import { Job } from 'bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';

import { Patient } from '../../patient/patient.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { DossierMedical } from '../../dossier-medical/dossier-medical.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { TransferJobData } from '../queue.service';
import { EmailService } from '../../email/email.service';
import { User } from '../../user/user.entity';
import { Staff } from '../../staff/staff.entity';

@Processor('transfer')
@Injectable()
export class TransferProcessor {
  private readonly logger = new Logger(TransferProcessor.name);

  constructor(
    private dataSource: DataSource,
    @InjectRepository(Patient)
    private patientRepo: Repository<Patient>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(Staff)
    private staffRepo: Repository<Staff>,
    private emailService: EmailService,
  ) {}

  @Process('process-transfer')
  async handleTransfer(job: Job<TransferJobData>) {
    const { patientId, fromUserId, toUserId, staffId, message } = job.data;

    this.logger.log(
      `Processing transfer job ${job.id}: Patient ${patientId} from User ${fromUserId} to User ${toUserId}`,
    );

    try {
      // Mettre à jour la progression
      await job.progress(10);

      // Récupérer les entités nécessaires
      const [patient, fromUser, toUser, staff] = await Promise.all([
        this.patientRepo.findOne({ where: { id: patientId } }),
        this.userRepo.findOne({ where: { id: fromUserId } }),
        this.userRepo.findOne({ where: { id: toUserId } }),
        this.staffRepo.findOne({ where: { id: staffId }, relations: ['user'] }),
      ]);

      if (!patient || !fromUser || !toUser || !staff) {
        throw new Error('Required entities not found');
      }

      await job.progress(30);

      // Transaction pour garantir l'intégrité
      await this.dataSource.transaction(async (manager) => {
        // 1. Transférer le patient
        patient.user = { id: toUserId } as User;
        patient.lastTransferDate = new Date();
        patient.lastTransferBy = staffId;
        await manager.save(patient);

        await job.progress(50);

        // 2. Transférer toutes les consultations
        await manager.update(
          Consultation,
          { patient: { id: patient.id } },
          { user: { id: toUserId } },
        );

        // 3. Transférer les dossiers médicaux
        await manager.update(
          DossierMedical,
          { patient: { id: patient.id } },
          { user: { id: toUserId } },
        );

        // Note: Les ordonnances sont automatiquement transférées via les consultations
        // car elles ont une relation ManyToOne avec Consultation

        await job.progress(70);

        // 5. Créer un log d'audit
        await manager.query(
          `INSERT INTO transfer_logs (patient_id, from_user_id, to_user_id, staff_id, message, transferred_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            patientId,
            fromUserId,
            toUserId,
            staffId,
            message || null,
            new Date(),
          ],
        );
      });

      await job.progress(90);

      // Envoyer des notifications par email
      await Promise.all([
        // Email à l'ancien propriétaire
        this.emailService.sendEmail({
          to: fromUser.email,
          subject: 'Transfert de patient effectué',
          template: 'patient-transfer-from',
          context: {
            patientName: `${patient.firstName} ${patient.lastName}`,
            toUserName: toUser.name || toUser.username,
            staffName: `${staff.prenom || ''} ${staff.nom}`.trim(),
            message,
          },
        }),

        // Email au nouveau propriétaire
        this.emailService.sendEmail({
          to: toUser.email,
          subject: 'Nouveau patient transféré',
          template: 'patient-transfer-to',
          context: {
            patientName: `${patient.firstName} ${patient.lastName}`,
            fromUserName: fromUser.name || fromUser.username,
            staffName: `${staff.prenom || ''} ${staff.nom}`.trim(),
            message,
          },
        }),
      ]);

      await job.progress(100);

      this.logger.log(`Transfer completed for patient ${patientId}`);

      return {
        success: true,
        patientId,
        fromUserId,
        toUserId,
        transferredAt: new Date(),
      };
    } catch (error) {
      this.logger.error(`Transfer job ${job.id} failed:`, error);
      throw error;
    }
  }

  /**
   * Gère les jobs échoués
   */
  @Process('failed')
  async handleFailedTransfer(job: Job<TransferJobData>) {
    this.logger.error(
      `Transfer job ${job.id} failed after ${job.attemptsMade} attempts`,
    );

    // Notifier l'administrateur
    const staff = await this.staffRepo.findOne({
      where: { id: job.data.staffId },
      relations: ['user'],
    });

    if (staff) {
      await this.emailService.sendEmail({
        to: staff.user.email,
        subject: 'Échec du transfert de patient',
        template: 'transfer-failed',
        context: {
          patientId: job.data.patientId,
          error: job.failedReason,
          attempts: job.attemptsMade,
        },
      });
    }
  }
}
