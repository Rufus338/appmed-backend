export class PatientUpdatedEvent {
  constructor(
    public readonly patientId: number,
    public readonly patientName: string,
    public readonly updateType: string,
    public readonly updatedAt: Date = new Date(),
  ) {}
}
