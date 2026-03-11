import { Test, TestingModule } from '@nestjs/testing';
import { QueueService } from './queue.service';
import { JobStatus } from 'bull';
import { Logger } from '@nestjs/common';

// Mock complet d'un job Bull
const createJobMock = () => ({
  id: 'job1',
  getState: jest.fn().mockResolvedValue('completed' as JobStatus),
  progress: jest.fn().mockReturnValue(100),
  returnvalue: 42,
  failedReason: undefined,
  remove: jest.fn(),
});

describe('QueueService', () => {
  let service: QueueService;
  let queueMock: any;
  let loggerMock: Logger;

  beforeEach(async () => {
    queueMock = {
      add: jest.fn().mockImplementation(() => Promise.resolve(createJobMock())),
      getJob: jest.fn().mockImplementation((jobId: string) => jobId === 'job1' ? Promise.resolve(createJobMock()) : Promise.resolve(undefined)),
      getWaitingCount: jest.fn().mockResolvedValue(1),
      getActiveCount: jest.fn().mockResolvedValue(2),
      getCompletedCount: jest.fn().mockResolvedValue(3),
      getFailedCount: jest.fn().mockResolvedValue(0),
      getDelayedCount: jest.fn().mockResolvedValue(0),
      getPausedCount: jest.fn().mockResolvedValue(0),
      clean: jest.fn().mockResolvedValue([{ id: 'job1' }]),
    };
    loggerMock = new Logger('QueueServiceTest');
    jest.spyOn(loggerMock, 'log').mockImplementation(() => {});
    jest.spyOn(loggerMock, 'error').mockImplementation(() => {});
    jest.spyOn(loggerMock, 'warn').mockImplementation(() => {});
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: QueueService, useFactory: (exportQ, transferQ, notifQ) => new QueueService(exportQ, transferQ, notifQ, loggerMock), inject: ['BullQueue_export', 'BullQueue_transfer', 'BullQueue_notification'] },
        { provide: 'BullQueue_export', useValue: queueMock },
        { provide: 'BullQueue_transfer', useValue: queueMock },
        { provide: 'BullQueue_notification', useValue: queueMock },
      ],
    }).compile();
    service = module.get<QueueService>(QueueService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('queueMock.add retourne bien un jobMock', async () => {
    const job = await queueMock.add('process-export', { type: 'pdf', entity: 'patient', userId: 1 }, {});
    expect(job).toHaveProperty('id', 'job1');
  });

  it('addExportJob ajoute un job', async () => {
    const job = await service.addExportJob({ type: 'pdf', entity: 'patient', userId: 1 });
    console.log('job retourné par addExportJob:', job);
    expect(queueMock.add).toHaveBeenCalledWith('process-export', { type: 'pdf', entity: 'patient', userId: 1 }, expect.any(Object));
    expect(job).toHaveProperty('id', 'job1');
  });

  it('addTransferJob ajoute un job', async () => {
    const job = await service.addTransferJob({ patientId: 1, fromUserId: 1, toUserId: 2, staffId: 3 });
    expect(queueMock.add).toHaveBeenCalledWith('process-transfer', { patientId: 1, fromUserId: 1, toUserId: 2, staffId: 3 }, expect.any(Object));
    expect(job).toHaveProperty('id', 'job1');
  });

  it('addNotificationJob ajoute un job', async () => {
    const job = await service.addNotificationJob({ type: 'email', to: 'a@b.com', subject: 's', content: 'c' });
    expect(queueMock.add).toHaveBeenCalledWith('send-notification', { type: 'email', to: 'a@b.com', subject: 's', content: 'c' }, expect.any(Object));
    expect(job).toHaveProperty('id', 'job1');
  });

  it('getJobStatus retourne le statut', async () => {
    const status = await service.getJobStatus('export', 'job1');
    expect(queueMock.getJob).toHaveBeenCalledWith('job1');
    expect(status).toEqual({
      status: 'completed',
      progress: 100,
      result: 42,
      failedReason: undefined,
    });
  });

  it('getJobStatus lève une erreur si le job est introuvable', async () => {
    await expect(service.getJobStatus('export', 'unknown')).rejects.toThrow('Job unknown not found in queue export');
  });

  it('cleanQueue ne plante pas', async () => {
    await expect(service.cleanQueue('export')).resolves.toBeUndefined();
    expect(queueMock.clean).toHaveBeenCalledTimes(2);
  });
}); 