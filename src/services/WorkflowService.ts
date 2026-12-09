import type {
  ActiveDossier,
  AppConfiguration,
  WorkflowStage,
  WorkflowState,
} from '../types/bihotz';
import { ArchiveService } from './ArchiveService';

const ALLOWED_TRANSITIONS: Record<WorkflowState, WorkflowState[]> = {
  IDLE: ['ANALYZING'],
  ANALYZING: ['IDENTIFY_REVIEW', 'IDLE'],
  IDENTIFY_REVIEW: ['PREPARING_FOLDER', 'IDLE'],
  PREPARING_FOLDER: ['SIGNATURE_MANAGEMENT', 'IDENTIFY_REVIEW'],
  SIGNATURE_MANAGEMENT: ['ARCHIVING', 'IDLE'],
  ARCHIVING: ['COMPLETED', 'SIGNATURE_MANAGEMENT'],
  COMPLETED: ['IDLE'],
};

/**
 * WorkflowService implements the strict finite state machine that guides the operator
 * step-by-step and prevents skipping stages or starting a second active dossier.
 */
export class WorkflowService {
  static canTransition(from: WorkflowState, to: WorkflowState): boolean {
    return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
  }

  static getStageForState(state: WorkflowState): WorkflowStage {
    switch (state) {
      case 'IDLE':
      case 'ANALYZING':
        return 1;
      case 'IDENTIFY_REVIEW':
      case 'PREPARING_FOLDER':
        return 2;
      case 'SIGNATURE_MANAGEMENT':
        return 3;
      case 'ARCHIVING':
      case 'COMPLETED':
        return 4;
    }
  }

  static hasUnresolvedDossier(dossier: ActiveDossier | null): boolean {
    if (!dossier) return false;
    return dossier.state !== 'IDLE' && dossier.state !== 'COMPLETED';
  }

  static createFreshDossier(config: AppConfiguration, isDemoMode: boolean): ActiveDossier {
    const now = new Date().toISOString();
    const num = String(Math.floor(1000 + Math.random() * 9000));
    const year = new Date().getFullYear();

    return {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      expedienteNumber: `BHZ-${year}-${num}`,
      createdAt: now,
      updatedAt: now,
      receivedAt: now,
      state: 'IDLE',
      isDemoMode,
      confirmedNombreApellidos: '',
      confirmedCic: '',
      confirmedEntidad: '',
      patientFolderName: '',
      preparedOriginalFileName: '',
      folderCreated: false,
      folderReused: false,
      signatureStatus: 'prepared',
      signedFileName: '',
      archiveResults: ArchiveService.createInitialArchiveState(
        config,
        'PENDIENTE',
        'PENDIENTE.pdf',
        { receivedAt: now },
        isDemoMode
      ),
      incidents: [],
    };
  }
}
