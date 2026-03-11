export class PatientCreatedEvent {
  constructor(
    public readonly patientId: number,
    public readonly patientName: string,
    public readonly dateOfBirth: Date,
    public readonly gender: string,
    public readonly structureId: number,
    public readonly createdAt: Date = new Date(),
  ) {}
}

export class PatientUpdatedEvent {
  constructor(
    public readonly patientId: number,
    public readonly patientName: string,
    public readonly updateType: string,
    public readonly updatedAt: Date = new Date(),
  ) {}
}

export class PatientTransferredEvent {
  constructor(
    public readonly patientId: number,
    public readonly patientName: string,
    public readonly fromStructureId: number,
    public readonly toStructureId: number,
    public readonly transferredBy: number,
    public readonly transferredAt: Date = new Date(),
  ) {}
}

export class PatientArchivedEvent {
  constructor(
    public readonly patientId: number,
    public readonly patientName: string,
    public readonly structureId: number,
    public readonly archivedAt: Date = new Date(),
  ) {}
}
