export type AppSection = 'workflow' | 'history' | 'settings';

export type WorkflowStage = 1 | 2 | 3 | 4;

export type WorkflowState =
  | 'IDLE'
  | 'ANALYZING'
  | 'IDENTIFY_REVIEW'
  | 'PREPARING_FOLDER'
  | 'SIGNATURE_MANAGEMENT'
  | 'ARCHIVING'
  | 'COMPLETED';

export type LanguageCode = 'es' | 'eu';
export type TextSizePreference = 'normal' | 'large';
export type DailyDateSource = 'reception' | 'signature' | 'archive';
export type SignatureModality = 'assisted' | 'automated_future';

export type SignatureStatus =
  | 'prepared'
  | 'sent'
  | 'pending'
  | 'received'
  | 'issue';

export type FieldRecognitionStatus =
  | 'identified'
  | 'review_needed'
  | 'not_found';

export type ExtractionMethod = 'pdf_text' | 'local_ocr' | 'manual';

export interface NormalizedBox {
  page: number; // 1-indexed
  x: number; // 0..1 relative to page width
  y: number; // 0..1 relative to page height (top-down)
  width: number; // 0..1
  height: number; // 0..1
  label: 'name' | 'cic' | 'entity';
}

export interface PatientExtractionResult {
  nombreApellidos: string;
  cic: string; // Always string to preserve leading zeros
  entidadDerivacion: string;
  isBihotzEntity: boolean;
  nameStatus: FieldRecognitionStatus;
  cicStatus: FieldRecognitionStatus;
  entityStatus: FieldRecognitionStatus;
  method: ExtractionMethod;
  pageCount: number;
  highlights: NormalizedBox[];
  warnings: string[];
}

export interface DocumentPayload {
  id: string;
  originalFileName: string;
  sizeBytes: number;
  sha256: string;
  bytes: Uint8Array;
  loadedAt: string;
  isSyntheticDemo: boolean;
  demoScenarioId?: string;
}

export interface SignedDocumentVerification {
  received: boolean;
  matchesCurrentPatient: boolean;
  signatureCandidate?: boolean;
  confirmedByOperator?: boolean;
  extractedCic: string;
  extractedName: string;
  cicMatches: boolean;
  nameMatches: boolean;
  // Never claim validated unless real cryptographic signature verification occurred
  electronicSignatureValidated: boolean;
  signatureValidationNote: string;
  discrepancies: string[];
  method: ExtractionMethod;
}

export type DestinationKey = 'patient_folder' | 'daily_folder' | 'general_archive';

export type CopyStatus =
  | 'pending'
  | 'copying'
  | 'verified'
  | 'failed'
  | 'already_exists';

export interface ArchiveDestinationResult {
  key: DestinationKey;
  label: string;
  targetDirectoryPath: string;
  fileName: string;
  status: CopyStatus;
  integrityVerified: boolean;
  sha256?: string;
  errorMessage?: string;
  savedAt?: string;
  storageAdapter: 'file_system_api' | 'demo_sandbox';
  canOpenFolder: boolean;
}

export interface FolderConflictInfo {
  existingFolderName: string;
  existingCic: string;
  existingPatientName: string;
  isSamePatientName: boolean;
  confirmedReuse: boolean;
}

export interface ActiveDossier {
  id: string;
  expedienteNumber: string;
  createdAt: string;
  updatedAt: string;
  receivedAt: string;
  signedAt?: string;
  archivedAt?: string;
  archiveStartedAt?: string;
  state: WorkflowState;
  isDemoMode: boolean;

  // Original document
  originalDocument?: DocumentPayload;
  extraction?: PatientExtractionResult;

  // Confirmed patient fields (mandatory human confirmation)
  confirmedNombreApellidos: string;
  confirmedCic: string;
  confirmedEntidad: string;
  humanConfirmedAt?: string;
  nonBihotzOverrideConfirmed?: boolean;

  // Folder & prepared original PDF
  patientFolderName: string;
  preparedOriginalFileName: string;
  folderCreated: boolean;
  folderReused: boolean;
  folderConflict?: FolderConflictInfo;
  originalSavedSha256?: string;
  originalStorageAdapter?: 'file_system_api' | 'demo_sandbox';

  // Signature step
  signatureStatus: SignatureStatus;
  signatureSentAt?: string;
  signatureNotes?: string;

  // Signed document
  signedDocument?: DocumentPayload;
  signedVerification?: SignedDocumentVerification;
  signedFileName: string;

  // Archive step (3 independent destinations)
  archiveResults: Record<DestinationKey, ArchiveDestinationResult>;

  // Incidents recorded cleanly without technical stack traces
  incidents: string[];
}

/**
 * Minimal non-clinical history record stored locally.
 * Intentionally avoids storing birth dates, phones, TIS, NASS, or clinical info.
 */
export interface HistoryEntry {
  id: string;
  expedienteNumber: string;
  date: string;
  updatedAt: string;
  // Minimal administrative reference only (CIC + initials or masked reference)
  cicReference: string;
  patientInitials: string;
  state: WorkflowState;
  statusLabel: 'completed' | 'in_progress' | 'pending_signature' | 'incident';
  destinationsCompleted: number; // 0..3
  destinationsTotal: 3;
  hasIncidents: boolean;
  incidentSummary?: string;
  isDemoMode: boolean;
  canResume: boolean;
}

export interface AppConfiguration {
  folders: {
    patientsRoot: string;
    dailyRegister: string;
    generalArchive: string;
    downloads: string;
    tempPending: string;
  };
  naming: {
    patientFolderTemplate: string;
    dailyFolderTemplate: string;
    originalPdfTemplate: string;
    signedPdfTemplate: string;
    dateFormat: 'YYYY-MM-DD' | 'DD-MM-YYYY' | 'YYYYMMDD';
    dailyDateSource: DailyDateSource;
  };
  signature: {
    platformUrl: string;
    modality: SignatureModality;
    autoDetectDownloads: boolean;
    recoveryInstruction: string;
  };
  email: {
    outlookIntegrationEnabled: boolean;
    subjectKeywords: string;
    senderFilter: string;
    manualImportFallback: boolean;
  };
  preferences: {
    language: LanguageCode;
    textSize: TextSizePreference;
    requireConfirmationOnStepChange: boolean;
    highContrast: boolean;
    reducedMotion: boolean;
  };
}

export interface FolderAuthorizationState {
  patientsRoot: boolean;
  dailyRegister: boolean;
  generalArchive: boolean;
  downloads: boolean;
  tempPending: boolean;
}

export interface ConfigValidationCheck {
  id: string;
  label: string;
  status: 'ok' | 'warning' | 'pending_integration';
  detail: string;
}

export interface AnalysisProgress {
  stepIndex: number;
  message: string;
  percent: number;
  method?: ExtractionMethod;
}

export interface DemoScenario {
  id: string;
  title: string;
  description: string;
  expectedBehavior: string;
  category: 'digital' | 'ocr' | 'zeros' | 'unreadable' | 'other_entity';
}
