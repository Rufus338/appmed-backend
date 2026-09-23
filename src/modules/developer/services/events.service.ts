import { Injectable, NotFoundException, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventRegistry } from '../entities/event-registry.entity';
import { WebhooksService } from './webhooks.service';

@Injectable()
export class EventsService implements OnModuleInit {
  constructor(
    @InjectRepository(EventRegistry)
    private readonly eventRepo: Repository<EventRegistry>,
    private readonly webhooksService: WebhooksService,
  ) {}

  async onModuleInit(): Promise<void> {
    // ✅ Les seeds d'événements ne doivent pas retarder le démarrage global.
    void this.seedDefaultEvents().catch((error) => {
      // eslint-disable-next-line no-console
      Logger.warn(
        `[EventsService] Default event seeding skipped during bootstrap: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  async seedDefaultEvents(): Promise<void> {
    const defaults: Array<Partial<EventRegistry>> = [
      {
        eventName: 'patient.created',
        domain: 'patient',
        description: 'Patient created',
        payloadSchema: { required: ['id', 'createdAt'] },
      },
      {
        eventName: 'patient.updated',
        domain: 'patient',
        description: 'Patient updated',
        payloadSchema: { required: ['id', 'updatedAt'] },
      },
      {
        eventName: 'consultation.created',
        domain: 'consultation',
        description: 'Consultation created',
        payloadSchema: { required: ['id', 'patientId'] },
      },
      {
        eventName: 'consultation.ai_completed',
        domain: 'consultation',
        description: 'AI analysis completed',
        payloadSchema: { required: ['consultationId', 'score'] },
      },
      {
        eventName: 'exam.requested',
        domain: 'exam',
        description: 'Exam requested',
        payloadSchema: { required: ['id', 'patientId'] },
      },
      {
        eventName: 'exam.validated',
        domain: 'exam',
        description: 'Exam validated',
        payloadSchema: { required: ['id', 'validatedAt'] },
      },
      {
        eventName: 'hospitalization.admitted',
        domain: 'hospitalization',
        description: 'Hospitalization admitted',
        payloadSchema: { required: ['id', 'patientId'] },
      },
      {
        eventName: 'hospitalization.discharged',
        domain: 'hospitalization',
        description: 'Hospitalization discharged',
        payloadSchema: { required: ['id', 'dischargedAt'] },
      },
      {
        eventName: 'prescription.issued',
        domain: 'prescription',
        description: 'Prescription issued',
        payloadSchema: { required: ['id', 'patientId'] },
      },
      {
        eventName: 'staff.invited',
        domain: 'staff',
        description: 'Staff invited',
        payloadSchema: { required: ['id', 'email'] },
      },
      {
        eventName: 'staff.role_changed',
        domain: 'staff',
        description: 'Staff role changed',
        payloadSchema: { required: ['membershipId', 'role'] },
      },
    ];

    for (const event of defaults) {
      const exists = await this.eventRepo.findOne({
        where: { eventName: event.eventName! },
      });
      if (!exists) {
        const row = this.eventRepo.create({
          version: 1,
          isActive: true,
          ...event,
        });
        await this.eventRepo.save(row);
      }
    }
  }

  async listEvents(): Promise<EventRegistry[]> {
    return this.eventRepo.find({ order: { domain: 'ASC', eventName: 'ASC' } });
  }

  async registerEvent(input: {
    eventName: string;
    domain: string;
    description: string;
    payloadSchema: Record<string, any>;
    version?: number;
  }): Promise<EventRegistry> {
    const row = this.eventRepo.create({
      ...input,
      version: input.version || 1,
      isActive: true,
    });

    return this.eventRepo.save(row);
  }

  async publishEvent(eventName: string, payload: Record<string, any>) {
    const event = await this.eventRepo.findOne({
      where: { eventName, isActive: true },
    });
    if (!event) throw new NotFoundException(`Event ${eventName} not found`);

    const requiredFields = event.payloadSchema?.required || [];
    for (const requiredField of requiredFields) {
      if (payload[requiredField] === undefined) {
        throw new NotFoundException(
          `Missing required payload field: ${requiredField}`,
        );
      }
    }

    const queued = await this.webhooksService.createDeliveriesForEvent(
      eventName,
      {
        event: eventName,
        version: event.version,
        createdAt: new Date().toISOString(),
        data: payload,
      },
    );

    return {
      event: eventName,
      queued: queued.queued,
    };
  }
}
