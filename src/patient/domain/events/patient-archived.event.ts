export class PatientArchivedEvent {
  constructor(
    public readonly patientId: number,
    public readonly patientName: string,
    public readonly structureId: number,
    public readonly archivedAt: Date = new Date(),
  ) {}
}
