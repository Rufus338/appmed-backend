import { AggregateRoot } from '@nestjs/cqrs';
import { PatientCreatedEvent } from './events/patient-created.event';
import { PatientUpdatedEvent } from './events/patient-updated.event';
import { PatientTransferredEvent } from './events/patient-transferred.event';
import { PatientArchivedEvent } from './events/patient-archived.event';

// Value Objects
export class PatientId {
  constructor(public readonly value: number) {
    if (value <= 0) {
      throw new Error('Patient ID must be positive');
    }
  }

  equals(other: PatientId): boolean {
    return this.value === other.value;
  }
}

export class FullName {
  constructor(
    public readonly firstName: string,
    public readonly lastName: string,
  ) {
    if (!firstName?.trim() || !lastName?.trim()) {
      throw new Error('First name and last name are required');
    }
  }

  get displayName(): string {
    return `${this.firstName} ${this.lastName}`;
  }

  equals(other: FullName): boolean {
    return (
      this.firstName === other.firstName && this.lastName === other.lastName
    );
  }
}

export class DateOfBirth {
  constructor(public readonly value: Date) {
    if (value > new Date()) {
      throw new Error('Date of birth cannot be in the future');
    }

    const age = this.calculateAge();
    if (age > 150) {
      throw new Error('Invalid date of birth - age exceeds 150 years');
    }
  }

  calculateAge(): number {
    const today = new Date();
    let age = today.getFullYear() - this.value.getFullYear();
    const monthDiff = today.getMonth() - this.value.getMonth();

    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < this.value.getDate())
    ) {
      age--;
    }

    return age;
  }

  equals(other: DateOfBirth): boolean {
    return this.value.getTime() === other.value.getTime();
  }
}

export class ContactInfo {
  constructor(
    public readonly phone?: string,
    public readonly address?: string,
  ) {
    if (phone && !this.isValidPhone(phone)) {
      throw new Error('Invalid phone number format');
    }
  }

  private isValidPhone(phone: string): boolean {
    const phoneRegex = /^\+?[\d\s\-\(\)]{8,15}$/;
    return phoneRegex.test(phone);
  }

  equals(other: ContactInfo): boolean {
    return this.phone === other.phone && this.address === other.address;
  }
}

export class MedicalInfo {
  constructor(
    public readonly allergies?: string,
    public readonly antecedentsMedicaux?: string,
    public readonly antecedentsChirurgicaux?: string,
    public readonly antecedentsFamiliaux?: string,
    public readonly profession?: string,
  ) {}

  equals(other: MedicalInfo): boolean {
    return (
      this.allergies === other.allergies &&
      this.antecedentsMedicaux === other.antecedentsMedicaux &&
      this.antecedentsChirurgicaux === other.antecedentsChirurgicaux &&
      this.antecedentsFamiliaux === other.antecedentsFamiliaux &&
      this.profession === other.profession
    );
  }
}

export enum Gender {
  MALE = 'male',
  FEMALE = 'female',
  OTHER = 'other',
}

export class StructureId {
  constructor(public readonly value: number) {
    if (value <= 0) {
      throw new Error('Structure ID must be positive');
    }
  }

  equals(other: StructureId): boolean {
    return this.value === other.value;
  }
}

// Patient Aggregate
export class Patient extends AggregateRoot {
  private constructor(
    private readonly _id: PatientId,
    private _fullName: FullName,
    private _dateOfBirth: DateOfBirth,
    private _gender: Gender,
    private _contactInfo: ContactInfo,
    private _medicalInfo: MedicalInfo,
    private readonly _structureId: StructureId,
    private _isArchived: boolean = false,
    private readonly _createdAt: Date = new Date(),
    private _updatedAt: Date = new Date(),
    private _lastTransferDate?: Date,
    private _lastTransferBy?: number,
  ) {
    super();
  }

  // Factory method for creating new patients
  static create(
    fullName: FullName,
    dateOfBirth: DateOfBirth,
    gender: Gender,
    contactInfo: ContactInfo,
    medicalInfo: MedicalInfo,
    structureId: StructureId,
  ): Patient {
    const patientId = new PatientId(0); // Will be set by repository

    const patient = new Patient(
      patientId,
      fullName,
      dateOfBirth,
      gender,
      contactInfo,
      medicalInfo,
      structureId,
    );

    patient.apply(
      new PatientCreatedEvent(
        patient.id.value,
        fullName.displayName,
        dateOfBirth.value,
        gender,
        structureId.value,
      ),
    );

    return patient;
  }

  // Factory method for reconstructing from database
  static fromPersistence(
    id: number,
    firstName: string,
    lastName: string,
    dateOfBirth: Date,
    gender: Gender,
    phone: string | undefined,
    address: string | undefined,
    allergies: string | undefined,
    antecedentsMedicaux: string | undefined,
    antecedentsChirurgicaux: string | undefined,
    antecedentsFamiliaux: string | undefined,
    profession: string | undefined,
    structureId: number,
    isArchived: boolean,
    createdAt: Date,
    updatedAt: Date,
    lastTransferDate?: Date,
    lastTransferBy?: number,
  ): Patient {
    return new Patient(
      new PatientId(id),
      new FullName(firstName, lastName),
      new DateOfBirth(dateOfBirth),
      gender,
      new ContactInfo(phone, address),
      new MedicalInfo(
        allergies,
        antecedentsMedicaux,
        antecedentsChirurgicaux,
        antecedentsFamiliaux,
        profession,
      ),
      new StructureId(structureId),
      isArchived,
      createdAt,
      updatedAt,
      lastTransferDate,
      lastTransferBy,
    );
  }

  // Getters
  get id(): PatientId {
    return this._id;
  }

  get fullName(): FullName {
    return this._fullName;
  }

  get dateOfBirth(): DateOfBirth {
    return this._dateOfBirth;
  }

  get age(): number {
    return this._dateOfBirth.calculateAge();
  }

  get gender(): Gender {
    return this._gender;
  }

  get contactInfo(): ContactInfo {
    return this._contactInfo;
  }

  get medicalInfo(): MedicalInfo {
    return this._medicalInfo;
  }

  get structureId(): StructureId {
    return this._structureId;
  }

  get isArchived(): boolean {
    return this._isArchived;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  get updatedAt(): Date {
    return this._updatedAt;
  }

  get lastTransferDate(): Date | undefined {
    return this._lastTransferDate;
  }

  get lastTransferBy(): number | undefined {
    return this._lastTransferBy;
  }

  // Business methods
  updatePersonalInfo(
    fullName: FullName,
    dateOfBirth: DateOfBirth,
    gender: Gender,
    contactInfo: ContactInfo,
  ): void {
    const hasChanges =
      !this._fullName.equals(fullName) ||
      !this._dateOfBirth.equals(dateOfBirth) ||
      this._gender !== gender ||
      !this._contactInfo.equals(contactInfo);

    if (hasChanges) {
      this._fullName = fullName;
      this._dateOfBirth = dateOfBirth;
      this._gender = gender;
      this._contactInfo = contactInfo;
      this._updatedAt = new Date();

      this.apply(
        new PatientUpdatedEvent(
          this.id.value,
          fullName.displayName,
          'personal_info',
        ),
      );
    }
  }

  updateMedicalInfo(medicalInfo: MedicalInfo): void {
    if (!this._medicalInfo.equals(medicalInfo)) {
      this._medicalInfo = medicalInfo;
      this._updatedAt = new Date();

      this.apply(
        new PatientUpdatedEvent(
          this.id.value,
          this.fullName.displayName,
          'medical_info',
        ),
      );
    }
  }

  transferToStructure(
    targetStructureId: StructureId,
    transferredBy: number,
  ): void {
    if (this._structureId.equals(targetStructureId)) {
      throw new Error('Cannot transfer patient to the same structure');
    }

    if (this._isArchived) {
      throw new Error('Cannot transfer archived patient');
    }

    const previousStructureId = this._structureId.value;

    // Note: In a real implementation, we would create a new Patient instance
    // for the target structure and archive this one
    this._lastTransferDate = new Date();
    this._lastTransferBy = transferredBy;
    this._updatedAt = new Date();

    this.apply(
      new PatientTransferredEvent(
        this.id.value,
        this.fullName.displayName,
        previousStructureId,
        targetStructureId.value,
        transferredBy,
      ),
    );
  }

  archive(): void {
    if (this._isArchived) {
      throw new Error('Patient is already archived');
    }

    this._isArchived = true;
    this._updatedAt = new Date();

    this.apply(
      new PatientArchivedEvent(
        this.id.value,
        this.fullName.displayName,
        this._structureId.value,
      ),
    );
  }

  restore(): void {
    if (!this._isArchived) {
      throw new Error('Patient is not archived');
    }

    this._isArchived = false;
    this._updatedAt = new Date();

    this.apply(
      new PatientUpdatedEvent(
        this.id.value,
        this.fullName.displayName,
        'restored',
      ),
    );
  }

  // Business rules validation
  canBeTransferred(): boolean {
    return !this._isArchived;
  }

  canBeModified(): boolean {
    return !this._isArchived;
  }

  isMinor(): boolean {
    return this.age < 18;
  }

  isSenior(): boolean {
    return this.age >= 65;
  }

  // For persistence mapping
  toPersistence(): any {
    return {
      id: this.id.value,
      firstName: this.fullName.firstName,
      lastName: this.fullName.lastName,
      dateOfBirth: this.dateOfBirth.value,
      gender: this.gender,
      phone: this.contactInfo.phone,
      address: this.contactInfo.address,
      allergies: this.medicalInfo.allergies,
      antecedentsMedicaux: this.medicalInfo.antecedentsMedicaux,
      antecedentsChirurgicaux: this.medicalInfo.antecedentsChirurgicaux,
      antecedentsFamiliaux: this.medicalInfo.antecedentsFamiliaux,
      profession: this.medicalInfo.profession,
      structureId: this.structureId.value,
      isArchived: this.isArchived,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      lastTransferDate: this.lastTransferDate,
      lastTransferBy: this.lastTransferBy,
    };
  }
}
