import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue, Job, JobStatus } from 'bull';

export interface ExportJobData {
  type: 'pdf' | 'csv';
  entity: 'consultation' | 'patient' | 'examen' | 'dossier';
  userId: number;
  filters?: Record<string, any>;
  email?: string;
}

export interface TransferJobData {
  patientId: number;
  fromUserId: number;
  toUserId: number;
  staffId: number;
  message?: string;
}

export interface NotificationJobData {
  type: 'email' | 'sms' | 'push';
  to: string;
  subject: string;
  content: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class QueueService {
  private readonly logger: Logger;

  constructor(
    @Optional() @InjectQueue('export') private exportQueue?: Queue,
    @Optional() @InjectQueue('transfer') private transferQueue?: Queue,
    @Optional() @InjectQueue('notification') private notificationQueue?: Queue,
    logger?: Logger,
  ) {
    this.logger = logger || new Logger(QueueService.name);
  }

  /**
   * Ajoute un job d'export dans la queue
   */
  async addExportJob(data: ExportJobData): Promise<Job<ExportJobData> | null> {
    if (!this.exportQueue) {
      this.logger.warn('Export queue not available, job not queued');
      return null;
    }

    const job = await this.exportQueue.add('process-export', data, {
      priority: data.type === 'pdf' ? 1 : 2,
      delay: 0,
    });

    this.logger.log(
      `Export job added: ${job.id} - ${data.entity} ${data.type}`,
    );
    return job;
  }

  /**
   * Ajoute un job de transfert dans la queue
   */
  async addTransferJob(data: TransferJobData): Promise<Job<TransferJobData> | null> {
    if (!this.transferQueue) {
      this.logger.warn('Transfer queue not available, job not queued');
      return null;
    }

    const job = await this.transferQueue.add('process-transfer', data, {
      priority: 1,
      attempts: 5,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
    });

    this.logger.log(
      `Transfer job added: ${job.id} - Patient ${data.patientId}`,
    );
    return job;
  }

  /**
   * Ajoute un job de notification dans la queue
   */
  async addNotificationJob(
    data: NotificationJobData,
  ): Promise<Job<NotificationJobData> | null> {
    if (!this.notificationQueue) {
      this.logger.warn('Notification queue not available, job not queued');
      return null;
    }

    const job = await this.notificationQueue.add('send-notification', data, {
      priority: data.type === 'sms' ? 1 : 2,
      removeOnComplete: 100,
    });

    this.logger.log(
      `Notification job added: ${job.id} - ${data.type} to ${data.to}`,
    );
    return job;
  }

  /**
   * Récupère le statut d'un job
   */
  async getJobStatus(
    queueName: string,
    jobId: string,
  ): Promise<{
    status: JobStatus | 'stuck';
    progress: number;
    result?: any;
    failedReason?: string;
  }> {
    const queue = this.getQueue(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not available`);
    }
    
    const job = await queue.getJob(jobId);

    if (!job) {
      throw new Error(`Job ${jobId} not found in queue ${queueName}`);
    }

    const status = await job.getState();
    const progress = job.progress();
    const result = job.returnvalue;
    const failedReason = job.failedReason;

    const response: any = {
      status,
      progress: typeof progress === 'number' ? progress : 0,
      result,
    };

    if (failedReason) {
      response.failedReason = failedReason;
    }

    return response;
  }

  /**
   * Annule un job
   */
  async cancelJob(queueName: string, jobId: string): Promise<void> {
    const queue = this.getQueue(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not available`);
    }
    
    const job = await queue.getJob(jobId);

    if (job) {
      await job.remove();
      this.logger.log(`Job ${jobId} cancelled from queue ${queueName}`);
    }
  }

  /**
   * Récupère les statistiques d'une queue
   */
  async getQueueStats(queueName: string): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
    paused: number;
  }> {
    const queue = this.getQueue(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not available`);
    }

    const [waiting, active, completed, failed, delayed, paused] =
      await Promise.all([
        queue.getWaitingCount(),
        queue.getActiveCount(),
        queue.getCompletedCount(),
        queue.getFailedCount(),
        queue.getDelayedCount(),
        queue.getPausedCount(),
      ]);

    return {
      waiting,
      active,
      completed,
      failed,
      delayed,
      paused,
    };
  }

  /**
   * Nettoie les jobs terminés d'une queue
   */
  async cleanQueue(queueName: string, grace: number = 3600000): Promise<void> {
    const queue = this.getQueue(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not available`);
    }

    const jobs = await Promise.all([
      queue.clean(grace, 'completed'),
      queue.clean(grace, 'failed'),
    ]);

    const totalCleaned = jobs.reduce((sum, cleaned) => sum + cleaned.length, 0);
    this.logger.log(`Cleaned ${totalCleaned} jobs from queue ${queueName}`);
  }

  /**
   * Récupère une queue par son nom
   */
  private getQueue(name: string): Queue | null {
    switch (name) {
      case 'export':
        return this.exportQueue || null;
      case 'transfer':
        return this.transferQueue || null;
      case 'notification':
        return this.notificationQueue || null;
      default:
        throw new Error(`Unknown queue: ${name}`);
    }
  }

  /**
   * Programme un job récurrent
   */
  async scheduleRecurringJob(
    queueName: string,
    jobName: string,
    data: any,
    cron: string,
  ): Promise<void> {
    const queue = this.getQueue(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not available`);
    }

    await queue.add(jobName, data, {
      repeat: {
        cron,
        tz: 'Europe/Paris',
      },
    });

    this.logger.log(
      `Scheduled recurring job ${jobName} in queue ${queueName} with cron ${cron}`,
    );
  }
}
