import { Patient, PatientId, StructureId } from './patient.aggregate';

export interface PatientRepositoryInterface {
  /**
   * Save a patient aggregate
   */
  save(patient: Patient): Promise<Patient>;

  /**
   * Find patient by ID
   */
  findById(id: PatientId): Promise<Patient | null>;

  /**
   * Find patients by structure with pagination
   */
  findByStructure(
    structureId: StructureId,
    page: number,
    limit: number,
    filters?: {
      search?: string;
      gender?: string;
      ageMin?: number;
      ageMax?: number;
      isArchived?: boolean;
    },
  ): Promise<{
    patients: Patient[];
    total: number;
    page: number;
    totalPages: number;
  }>;

  /**
   * Find patients by name (search)
   */
  findByName(
    structureId: StructureId,
    searchTerm: string,
    limit?: number,
  ): Promise<Patient[]>;

  /**
   * Check if patient exists by ID
   */
  exists(id: PatientId): Promise<boolean>;

  /**
   * Delete patient (soft delete - archive)
   */
  archive(id: PatientId): Promise<void>;

  /**
   * Count patients by structure
   */
  countByStructure(
    structureId: StructureId,
    filters?: {
      isArchived?: boolean;
      gender?: string;
    },
  ): Promise<number>;

  /**
   * Find patients for transfer validation
   */
  findForTransfer(id: PatientId): Promise<Patient | null>;

  /**
   * Get next available patient ID
   */
  getNextId(): Promise<PatientId>;
}
