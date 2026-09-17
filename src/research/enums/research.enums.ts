/** Workflow d'une étude de recherche (transitions contrôlées). */
export enum ResearchStudyStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  ACTIVE = 'ACTIVE',
  CLOSED = 'CLOSED',
  REVOKED = 'REVOKED',
}

export enum ResearchRunStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum ResearchExportLevel {
  /** Agrégats uniquement (k-anonymat) — aucun identifiant, même pseudonyme. */
  AGGREGATED_ONLY = 'AGGREGATED_ONLY',
  /** Lignes pseudonymisées (PID, dates décalées) — palier ultérieur. */
  PSEUDONYMIZED = 'PSEUDONYMIZED',
}

export enum ResearchExportFormat {
  CSV = 'CSV',
}

export enum ResearchExportStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/** Actions tracées dans `research_access_log`. */
export enum ResearchAccessAction {
  CREATE_STUDY = 'CREATE_STUDY',
  VIEW_STUDY = 'VIEW_STUDY',
  UPDATE_STUDY = 'UPDATE_STUDY',
  SUBMIT_STUDY = 'SUBMIT_STUDY',
  APPROVE_STUDY = 'APPROVE_STUDY',
  REJECT_STUDY = 'REJECT_STUDY',
  ACTIVATE_STUDY = 'ACTIVATE_STUDY',
  RUN_STUDY = 'RUN_STUDY',
  EXPORT_STUDY = 'EXPORT_STUDY',
  DOWNLOAD_EXPORT = 'DOWNLOAD_EXPORT',
  CLOSE_STUDY = 'CLOSE_STUDY',
  REVOKE_STUDY = 'REVOKE_STUDY',
}

export const RESEARCH_ALLOWED_TRANSITIONS: Record<
  ResearchStudyStatus,
  ResearchStudyStatus[]
> = {
  [ResearchStudyStatus.DRAFT]: [
    ResearchStudyStatus.SUBMITTED,
    ResearchStudyStatus.REVOKED,
  ],
  [ResearchStudyStatus.SUBMITTED]: [
    ResearchStudyStatus.APPROVED,
    ResearchStudyStatus.REJECTED,
    ResearchStudyStatus.REVOKED,
  ],
  [ResearchStudyStatus.APPROVED]: [
    ResearchStudyStatus.ACTIVE,
    ResearchStudyStatus.REVOKED,
  ],
  [ResearchStudyStatus.REJECTED]: [ResearchStudyStatus.REVOKED],
  [ResearchStudyStatus.ACTIVE]: [
    ResearchStudyStatus.CLOSED,
    ResearchStudyStatus.REVOKED,
  ],
  [ResearchStudyStatus.CLOSED]: [ResearchStudyStatus.REVOKED],
  [ResearchStudyStatus.REVOKED]: [],
};

/** Clés interdites dans une spec d'étude : identifiants directs ou de scope. */
export const FORBIDDEN_SPEC_KEYS: readonly string[] = [
  'nom',
  'prenom',
  'prénom',
  'firstname',
  'lastname',
  'first_name',
  'last_name',
  'telephone',
  'téléphone',
  'phone',
  'adresse',
  'address',
  'email',
  'cni',
  'passport',
  'ssn',
  'tenantid',
  'tenant_id',
  'userid',
  'user_id',
  'structureid',
  'structure_id',
];
