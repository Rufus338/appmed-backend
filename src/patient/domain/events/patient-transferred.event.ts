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
