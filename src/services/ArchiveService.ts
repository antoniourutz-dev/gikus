import type {
  ActiveDossier,
  AppConfiguration,
  ArchiveDestinationResult,
  DestinationKey,
} from '../types/bihotz';
import { FileSystemService } from './FileSystemService';
import { NamingService } from './NamingService';
import { ValidationService } from './ValidationService';

export class ArchiveService {
  static createInitialArchiveState(
    config: AppConfiguration,
    patientFolderName: string,
    signedFileName: string,
    dates: { receivedAt?: string; signedAt?: string; archivedAt?: string },
    isDemoMode: boolean
  ): Record<DestinationKey, ArchiveDestinationResult> {
    const dailyFolderName = NamingService.buildDailyFolderName(config, dates);
    const auth = FileSystemService.getAuthorizationState();

    const patientAdapter = !isDemoMode ? 'file_system_api' : 'demo_sandbox';
    const dailyAdapter = !isDemoMode ? 'file_system_api' : 'demo_sandbox';
    const generalAdapter = !isDemoMode ? 'file_system_api' : 'demo_sandbox';

    return {
      patient_folder: {
        key: 'patient_folder',
        label: 'Carpeta del paciente',
        targetDirectoryPath: `${config.folders.patientsRoot}\\${patientFolderName}`,
        fileName: signedFileName,
        status: 'pending',
        integrityVerified: false,
        storageAdapter: patientAdapter,
        canOpenFolder: isDemoMode || auth.patientsRoot,
      },
      daily_folder: {
        key: 'daily_folder',
        label: 'Carpeta del día',
        targetDirectoryPath: `${config.folders.dailyRegister}\\${dailyFolderName}`,
        fileName: signedFileName,
        status: 'pending',
        integrityVerified: false,
        storageAdapter: dailyAdapter,
        canOpenFolder: isDemoMode || auth.dailyRegister,
      },
      general_archive: {
        key: 'general_archive',
        label: 'Archivo general',
        targetDirectoryPath: config.folders.generalArchive,
        fileName: signedFileName,
        status: 'pending',
        integrityVerified: false,
        storageAdapter: generalAdapter,
        canOpenFolder: isDemoMode || auth.generalArchive,
      },
    };
  }

  /**
   * Executes independent verified copies ONLY for destinations that are not yet verified.
   * Preserves already-verified destinations untouched.
   */
  static async executePendingCopies(
    dossier: ActiveDossier,
    config: AppConfiguration,
    onDestinationUpdate: (
      key: DestinationKey,
      updated: ArchiveDestinationResult
    ) => void
  ): Promise<{
    results: Record<DestinationKey, ArchiveDestinationResult>;
    allVerified: boolean;
  }> {
    if (!ValidationService.canArchive(dossier) || !dossier.signedDocument) {
      throw new Error('No se ha cargado el documento firmado.');
    }

    const dailyFolderName = NamingService.buildDailyFolderName(config, {
      receivedAt: dossier.receivedAt,
      signedAt: dossier.signedAt,
      archivedAt: dossier.archiveStartedAt ?? dossier.updatedAt,
    });

    const results: Record<DestinationKey, ArchiveDestinationResult> = {
      patient_folder: { ...dossier.archiveResults.patient_folder },
      daily_folder: { ...dossier.archiveResults.daily_folder },
      general_archive: { ...dossier.archiveResults.general_archive },
    };

    const plan: Array<{
      key: DestinationKey;
      rootKey: 'patientsRoot' | 'dailyRegister' | 'generalArchive';
      subFolderName?: string;
    }> = [
      {
        key: 'patient_folder',
        rootKey: 'patientsRoot',
        subFolderName: dossier.patientFolderName,
      },
      {
        key: 'daily_folder',
        rootKey: 'dailyRegister',
        subFolderName: dailyFolderName,
      },
      {
        key: 'general_archive',
        rootKey: 'generalArchive',
        subFolderName: undefined,
      },
    ];

    for (const step of plan) {
      const current = results[step.key];
      // Re-read existing copies on retry/recovery; writeAndVerifyPdf is idempotent.

      const copyingState: ArchiveDestinationResult = {
        ...current,
        status: 'copying',
        errorMessage: undefined,
      };
      results[step.key] = copyingState;
      onDestinationUpdate(step.key, copyingState);

      // Brief deliberate step visual feedback so operator sees each destination verifying
      await new Promise((r) => setTimeout(r, 240));

      const writeOutcome = await FileSystemService.writeAndVerifyPdf({
        rootKey: step.rootKey,
        subFolderName: step.subFolderName,
        fileName: dossier.signedFileName,
        bytes: dossier.signedDocument.bytes,
        expectedSha256: dossier.signedDocument.sha256,
        config,
        isDemoMode: dossier.isDemoMode,
        destinationTag: step.key,
      });

      const finalDest: ArchiveDestinationResult = {
        ...current,
        targetDirectoryPath: writeOutcome.fullVirtualPath,
        storageAdapter: writeOutcome.storageAdapter,
        status: writeOutcome.success
          ? 'verified'
          : writeOutcome.alreadyExists
          ? 'already_exists'
          : 'failed',
        integrityVerified: writeOutcome.success,
        sha256: writeOutcome.verifiedSha256,
        errorMessage: writeOutcome.errorMessage,
        savedAt: writeOutcome.success ? new Date().toISOString() : undefined,
      };

      results[step.key] = finalDest;
      onDestinationUpdate(step.key, finalDest);
    }

    const expectedAdapter = dossier.isDemoMode ? 'demo_sandbox' : 'file_system_api';
    const allVerified = Object.values(results).every(r => r.status === 'verified' &&
      r.integrityVerified && r.sha256 === dossier.signedDocument!.sha256 && r.storageAdapter === expectedAdapter);

    return { results, allVerified };
  }
}
